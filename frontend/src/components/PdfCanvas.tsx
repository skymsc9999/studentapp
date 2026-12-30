import { useEffect, useRef, useState } from 'react';
import { Alert, CircularProgress } from '@mui/material';
import { GlobalWorkerOptions, TextLayer, getDocument, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&url';

GlobalWorkerOptions.workerSrc = worker;
const resources = import.meta.env.DEV ? '/node_modules/pdfjs-dist' : '/pdf';

export function openPdf(url: string) {
  return getDocument({
    url,
    wasmUrl: `${resources}/wasm/`,
    standardFontDataUrl: `${resources}/standard_fonts/`,
  });
}

type Rect = { left: number; top: number; width: number; height: number };
export type Highlight = { text: string; boxes: Rect[] };

// Page-relative geometry keeps ink aligned across zoom, rotation and screen sizes.
export function selection(layer: HTMLElement): Highlight | null {
  const selected = window.getSelection();
  if (!selected?.rangeCount || !selected.toString().trim()) return null;
  const range = selected.getRangeAt(0);
  if (!layer.contains(range.commonAncestorContainer)) return null;
  const page = layer.getBoundingClientRect();
  const boxes = Array.from(range.getClientRects())
    .filter(r => r.width > 0 && r.height > 0)
    .map(r => ({
      left: (r.left - page.left) / page.width,
      top: (r.top - page.top) / page.height,
      width: r.width / page.width,
      height: r.height / page.height,
    }));
  return boxes.length ? { text: selected.toString().trim(), boxes } : null;
}

export function PdfCanvas({ pdf, page, zoom, changeZoom, highlights, query, onSelection }: {
  pdf: PDFDocumentProxy; page: number; zoom: number;
  changeZoom: (z: number) => void; highlights: Highlight[];
  query: string; onSelection: (h: Highlight | null) => void;
}) {
  const scroll = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [status, setStatus] = useState('loading');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const el = scroll.current!;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = scroll.current!;
    let initial = 0;
    let next = zoom;
    const distance = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY);
    function start(e: TouchEvent) {
      if (e.touches.length === 2) initial = distance(e);
    }
    function move(e: TouchEvent) {
      if (!initial || e.touches.length !== 2) return;
      e.preventDefault();
      next = Math.min(3, Math.max(1, zoom * distance(e) / initial));
      paper.current!.style.transform = `scale(${next / zoom})`;
    }
    function end() {
      if (!initial) return;
      initial = 0;
      paper.current!.style.transform = '';
      changeZoom(next);
    }
    el.addEventListener('touchstart', start);
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [zoom, changeZoom]);

  useEffect(() => {
    scroll.current!.scrollTo(0, 0);
    onSelection(null);
  }, [page, pdf, onSelection]);

  useEffect(() => {
    if (!width) return;
    const holder = paper.current!;
    let stopped = false;
    let task: RenderTask | undefined;
    let text: TextLayer | undefined;
    let release: (() => void) | undefined;
    async function paint() {
      setStatus('loading');
      const sheet = await pdf.getPage(page);
      if (stopped) return;
      release = () => sheet.cleanup();
      const scale = Math.min(width, 980) * zoom / sheet.getViewport({ scale: 1 }).width;
      const viewport = sheet.getViewport({ scale });
      // Bound memory on high-DPI phones; only the current page has a canvas.
      const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(6400000 / (viewport.width * viewport.height)));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width * ratio);
      canvas.height = Math.round(viewport.height * ratio);
      const layer = document.createElement('div');
      layer.className = 'pdf-text';
      holder.style.width = `${viewport.width}px`;
      holder.style.height = `${viewport.height}px`;
      holder.style.setProperty('--total-scale-factor', String(scale));
      const content = holder.querySelector('.pdf-content')!;
      content.replaceChildren(canvas, layer);
      task = sheet.render({ canvas, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
      await task.promise;
      if (stopped) return;
      text = new TextLayer({ container: layer, viewport, textContentSource: sheet.streamTextContent() });
      await text.render();
      if (!stopped) {
        setStatus('');
        setVersion(v => v + 1);
      }
    }
    void paint().catch(() => { if (!stopped) setStatus('Unable to display this page. Try opening the PDF in a new tab.'); });
    return () => {
      stopped = true;
      task?.cancel();
      text?.cancel();
      release?.();
      const canvas = holder.querySelector('canvas');
      if (canvas) canvas.width = canvas.height = 0;
      holder.querySelector('.pdf-content')?.replaceChildren();
    };
  }, [pdf, page, width, zoom]);

  useEffect(() => {
    const layer = paper.current!;
    const select = () => onSelection(selection(layer));
    document.addEventListener('selectionchange', select);
    return () => document.removeEventListener('selectionchange', select);
  }, [onSelection]);

  useEffect(() => {
    if (status) return;
    const spans = Array.from(paper.current!.querySelectorAll('.pdf-text span'));
    let full = '';
    const offsets = spans.map(span => {
      span.classList.remove('pdf-hit');
      const start = full.length;
      full += (span.textContent ?? '').toLowerCase().replace(/\s+/g, '');
      return start;
    });
    const needle = query.toLowerCase().replace(/\s+/g, '');
    if (!needle) return;
    let i = 0;
    for (let at = full.indexOf(needle); at >= 0; at = full.indexOf(needle, at + needle.length)) {
      while (offsets[i + 1] <= at) i++;
      while (offsets[i] < at + needle.length) spans[i++].classList.add('pdf-hit');
      i = Math.max(0, i - 1);
    }
    paper.current!.querySelector('.pdf-hit')?.scrollIntoView({ block: 'center', inline: 'center' });
  }, [query, version, status]);

  return <div className="pdf-scroll" ref={scroll} tabIndex={0} aria-label={`PDF page ${page}`}>
    {status && <div className="pdf-status">{status === 'loading' ? <CircularProgress size={28}/> : <Alert severity="error">{status}</Alert>}</div>}
    <div className="pdf-paper" ref={paper}>
      <div className="pdf-content"/>
      {highlights.flatMap((h, i) => h.boxes.map((r, j) => <i className="pdf-ink" key={`${i}:${j}`}
        style={{ left: `${100*r.left}%`, top: `${100*r.top}%`, width: `${100*r.width}%`, height: `${100*r.height}%` }}/>))}
    </div>
  </div>;
}
