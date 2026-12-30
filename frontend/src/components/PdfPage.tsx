import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Box, Button, CircularProgress, Drawer, IconButton, ListItemButton, TextField, Tooltip, Typography, useMediaQuery } from '@mui/material';
import { Add, Bookmark, BookmarkBorder, ChevronLeft, ChevronRight, Close, DarkModeOutlined, DeleteOutlined, DownloadDone, FileDownloadOutlined, Fullscreen, FullscreenExit, Highlight, LightModeOutlined, MenuBook, Notes, OpenInNew, Remove, Search, SchoolOutlined } from '@mui/icons-material';
import { del, get, keys, set } from 'idb-keyval';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { api, type PdfFileEntry } from '../api';
import { PdfCanvas, openPdf, type Highlight as Ink } from './PdfCanvas';
import './pdf.css';

type Entry = { bookmark?: boolean; note?: string; ink?: Ink[] };
type Panel = 'Chapters' | 'Find in chapter' | 'Notes & bookmarks' | 'Study tools';
type Props = {
  userId: number;
  offline?: boolean;
  tools?: (file: PdfFileEntry, page: number, quote: string) => ReactNode;
  timer?: (file: PdfFileEntry) => ReactNode;
};

function Action({ label, icon, click, active, disabled }: {
  label: string; icon: ReactNode; click: () => void; active?: boolean; disabled?: boolean;
}) {
  return <Tooltip title={label}><span><IconButton size="small" aria-label={label} disabled={disabled}
    color={active ? 'primary' : 'inherit'} onClick={click}>{icon}</IconButton></span></Tooltip>;
}

function Find({ pdf, jump }: {pdf: PDFDocumentProxy; jump: (n: number, q: string) => void}) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<{page:number; text:string}[]>([]);
  const [progress, setProgress] = useState('');
  useEffect(() => {
    let stopped = false;
    setHits([]);
    setProgress('');
    const needle = query.toLowerCase().trim().replace(/\s+/g, '');
    if (!needle) return;
    async function search() {
      for (let page = 1; page <= pdf.numPages && !stopped; page++) {
        setProgress(`Searching page ${page} of ${pdf.numPages}`);
        const sheet = await pdf.getPage(page);
        const content = await sheet.getTextContent();
        if (stopped) return;
        const text = content.items.map(i => 'str' in i ? i.str : '').join(' ').replace(/\s+/g, ' ');
        const at = text.toLowerCase().replace(/\s/g, '').indexOf(needle);
        if (at < 0) continue;
        let start = 0, count = 0;
        while (start < text.length && count < at) if (text[start++] !== ' ') count++;
        const snippet = text.slice(Math.max(0, start-38), start+85);
        setHits(h => [...h, { page, text:snippet }]);
      }
      if (!stopped) setProgress('Done');
    }
    const id = setTimeout(() => void search().catch(() => { if (!stopped) setProgress('Search interrupted'); }), 300);
    return () => { stopped = true; clearTimeout(id); };
  }, [query, pdf]);
  return <>
    <TextField fullWidth autoFocus size="small" label="Search this PDF" value={query} onChange={e => setQuery(e.target.value)}/>
    <Typography sx={{ my: 2 }} variant="body2" role="status">{progress === 'Done' ? `${hits.length} matching pages` : progress}</Typography>
    {hits.map(h => <ListItemButton key={h.page} onClick={() => jump(h.page,query.trim())} sx={{display:'block', overflowWrap:'anywhere'}}>
      <b>Page {h.page}</b><br/>{h.text}
    </ListItemButton>)}
  </>;
}

export default function PdfPage({userId, offline = false, tools, timer}: Props) {
  const prefix = `ncert:${userId}:`;
  const [files,setFiles] = useState<PdfFileEntry[]>([]);
  const [chosen,setChosen] = useState(() => localStorage.getItem(prefix+'last'));
  const [downloads,setDownloads] = useState<string[]>([]);
  const [error,setError] = useState('');
  const [filter,setFilter] = useState('');
  const [drawer,setDrawer] = useState(false);
  const [collapsed,setCollapsed] = useState(false);
  const [full,setFull] = useState(false);
  const wide = useMediaQuery('(min-width: 1200px)');
  const side = wide && !collapsed && !full;
  const file = files.find(f=>f.file === chosen) ?? files[0];

  useEffect(() => {
    let ignore = false;
    async function load() {
      const saved = (await keys().catch(()=>[])).map(String).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length));
      const list: PdfFileEntry[] = offline ? JSON.parse(localStorage.getItem(prefix+'catalog') ?? '[]') : await api.getPdfFiles();
      if (ignore) return;
      if (!offline && list.length) localStorage.setItem(prefix+'catalog', JSON.stringify(list));
      const available = offline ? list.filter(f=>saved.includes(f.file)) : list;
      setDownloads(saved);
      setFiles(available);
      if (!available.length) setError(offline ? 'No chapters saved on this device. Reconnect to open the library.' : 'No chapter PDFs found. Check the server library folder.');
    }
    void load().catch(e=>{if (!ignore) setError(String(e));});
    return () => { ignore = true; };
  }, [prefix,offline]);
  useEffect(()=>{
    if (!full) return;
    const reset = (e:KeyboardEvent)=>{if(e.key==='Escape') setFull(false);};
    document.addEventListener('keydown',reset);
    return ()=>document.removeEventListener('keydown',reset);
  },[full]);
  if (error) return <Alert severity="warning">{error}</Alert>;
  if (!file) return <CircularProgress aria-label="Loading chapters"/>;
  const library = <Box sx={{p:1.5}}>
    <Typography sx={{mb:1.5,fontWeight:700}}>NCERT Library · {files.length}</Typography>
    <TextField size="small" fullWidth label="Filter chapters" value={filter} onChange={e=>setFilter(e.target.value)}/>
    {files.filter(f=>`${f.subject} ${f.level} ${f.title}`.toLowerCase().includes(filter.toLowerCase())).map((f,i,arr)=>
      <Box key={f.file}>
        {arr[i-1]?.book!==f.book && <Typography variant="overline" color="primary" sx={{display:'block',mt:1.5,fontWeight:750}}>{[f.subject,f.level,f.part].filter(Boolean).join(' · ')}</Typography>}
        <ListItemButton selected={file.file===f.file} sx={{borderRadius:2,fontSize:14,gap:1,px:1.25,minHeight:44}}
          onClick={()=>{setChosen(f.file);setDrawer(false);setFilter('');}}>
          <span>{f.chapter}. {f.title}</span>{downloads.includes(f.file)&&<DownloadDone fontSize="small" color="success"/>}
        </ListItemButton>
      </Box>)}
  </Box>;
  return <div className={`pdf-reader${full?' pdf-full':''}`}>
    {side&&<aside>{library}</aside>}
    <Drawer open={drawer} onClose={()=>setDrawer(false)} slotProps={{paper:{sx:{width:'min(90vw,340px)'}}}}>
      <Box sx={{alignSelf:'end'}}><Action label="Close library" icon={<Close/>} click={()=>setDrawer(false)}/></Box>{library}
    </Drawer>
    <Reader key={file.file} {...{file,prefix,offline,tools,timer,full}}
      toggleFull={()=>setFull(!full)}
      toggleLibrary={()=>wide&&!full?setCollapsed(!collapsed):setDrawer(true)}
      downloaded={downloads.includes(file.file)}
      updateDownloads={saved=>setDownloads(list=>saved?[...list,file.file]:list.filter(n=>n!==file.file))}/>
  </div>;
}

function Reader({file,prefix,offline,tools,timer,full,toggleFull,toggleLibrary,downloaded,updateDownloads}:
  Omit<Props,'userId'> & {file:PdfFileEntry;prefix:string;full:boolean;toggleFull:()=>void;toggleLibrary:()=>void;downloaded:boolean;updateDownloads:(saved:boolean)=>void}) {
  const key = prefix+file.file;
  const [page,setPage] = useState(()=>Number(localStorage.getItem(key+':page'))||1);
  const [records,setRecords] = useState<Record<number,Entry>>(()=>JSON.parse(localStorage.getItem(key+':notes')??'{}'));
  const [panel,setPanel] = useState<Panel>();
  const [zoom,setZoom] = useState(1);
  const [night,setNight] = useState(()=>localStorage.getItem(prefix+'night')==='true');
  const [loaded,setLoaded] = useState<{pdf:PDFDocumentProxy; blob:Blob; url:string}>();
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');
  const [selected,setSelected] = useState<Ink|null>(null);
  const [query,setQuery] = useState('');
  const [saving,setSaving] = useState(false);
  const entry = records[page] ?? {};
  const pdf = loaded?.pdf;
  useEffect(()=>{
    const controller = new AbortController();
    let url = '';
    let task: ReturnType<typeof openPdf> | undefined;
    async function load() {
      const cached = await get<Blob>(key).catch(()=>undefined);
      if (offline && !cached) throw new Error('This saved copy is no longer available.');
      const blob = cached ?? await api.getPdf(file.file,controller.signal);
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      task = openPdf(url);
      const pdf = await task.promise;
      if (controller.signal.aborted) return;
      setPage(n=>Math.min(n,pdf.numPages));
      setLoaded({blob,url,pdf});
    }
    void load().catch(e=>{if(!controller.signal.aborted) setError(String(e));});
    return ()=>{controller.abort();void task?.destroy();if(url) URL.revokeObjectURL(url);};
  },[file.file,key,offline]);
  useEffect(()=>{
    if (!pdf) return;
    localStorage.setItem(prefix+'last',file.file);
    localStorage.setItem(key+':page', String(page));
  },[file.file,prefix,key,page,pdf]);
  function jump(n:number,q='') {
    if(!pdf||!Number.isInteger(n)||n<1||n>pdf.numPages) return;
    setPage(n);setQuery(q);setPanel(undefined);
  }
  function update(change:Entry) {
    const next = {...records,[page]:{...entry,...change}};
    setRecords(next);
    try {localStorage.setItem(key+':notes',JSON.stringify(next));}
    catch {setMessage('Browser storage full. Your latest edits are not saved.');}
  }
  async function saveOffline() {
    if(!loaded) return;
    setSaving(true);
    try {
      if(downloaded) await del(key); else await set(key,loaded.blob);
      updateDownloads(!downloaded);
      setMessage(downloaded?'Offline copy removed.':'Saved for offline reading on this device.');
    } catch {setMessage('Could not update offline storage. Check available space.');}
    finally {setSaving(false);}
  }
  const pages = Object.entries(records).filter(([,v])=>v.bookmark||v.note||v.ink?.length);
  return <section className={`pdf-view${night?' pdf-night':''}`} aria-label="NCERT reader">
    <div className="pdf-heading">
      <Action label="Chapters" click={toggleLibrary} icon={<MenuBook/>}/>
      <div><small>{file.subject} · {file.level} · Ch. {file.chapter}</small><strong title={file.title}>{file.title}</strong></div>
      <Action label={entry.bookmark?'Remove bookmark':'Bookmark page'} active={entry.bookmark} icon={entry.bookmark?<Bookmark/>:<BookmarkBorder/>} click={()=>update({bookmark:!entry.bookmark})}/>
      <Action label={full?'Exit full screen':'Full screen'} icon={full?<FullscreenExit/>:<Fullscreen/>} click={toggleFull}/>
    </div>
    <div className="pdf-tools">
      <Action label="Find in chapter" icon={<Search/>} disabled={!pdf} click={()=>setPanel('Find in chapter')}/>
      <Action label="Notes & bookmarks" icon={<Notes/>} click={()=>setPanel('Notes & bookmarks')}/>
      <Action label="Highlight selection" icon={<Highlight/>} active={!!selected} click={()=>{
        if(!selected){setMessage('Select text on the page first, then tap the highlighter.');return;}
        update({ink:[...entry.ink??[],selected]});window.getSelection()?.removeAllRanges();setSelected(null);setMessage('');
      }}/>
      <Action label={night?'Day reading':'Night reading'} icon={night?<LightModeOutlined/>:<DarkModeOutlined/>} click={()=>{setNight(!night);localStorage.setItem(prefix+'night',String(!night));}}/>
      {!offline&&<Action label={downloaded?'Remove offline copy':'Save offline'} disabled={!pdf||saving} active={downloaded} icon={downloaded?<DownloadDone/>:<FileDownloadOutlined/>} click={()=>void saveOffline()}/>}
      {loaded&&<IconButton size="small" aria-label="Open in new tab" title="Open in new tab" href={loaded.url} target="_blank" rel="noopener noreferrer"><OpenInNew/></IconButton>}
      {tools&&<Action label="Study tools" icon={<SchoolOutlined/>} click={()=>setPanel('Study tools')}/>}
      {timer?.(file)}
    </div>
    {message&&<Alert severity="info" onClose={()=>setMessage('')}>{message}</Alert>}
    {query&&<Alert onClose={()=>setQuery('')} severity="info">Find: {query}</Alert>}
    {error?<Alert severity="error">{error}</Alert>:pdf?
      <PdfCanvas {...{pdf,page,zoom,query}} changeZoom={setZoom} highlights={entry.ink??[]} onSelection={setSelected}/>
      :<div className="pdf-status"><CircularProgress size={28}/></div>}
    <div className="pdf-controls">
      <Action label="Previous page" icon={<ChevronLeft/>} click={()=>jump(page-1)} disabled={page===1}/>
      <input aria-label="Page number" key={page} defaultValue={page} inputMode="numeric"
        onKeyDown={e=>{if(e.key==='Enter') e.currentTarget.blur();}}
        onBlur={e=>{jump(Number(e.target.value));e.target.value=String(page);}}/>
      <span>/ {pdf?.numPages??'–'}</span>
      <Action label="Next page" icon={<ChevronRight/>} click={()=>jump(page+1)} disabled={!pdf||page===pdf.numPages}/>
      <span style={{flex:1}}/>
      <Action label="Zoom out" icon={<Remove/>} disabled={zoom<=1} click={()=>setZoom(Math.max(1,zoom-.25))}/>
      <button aria-label="Fit width" onClick={()=>setZoom(1)}>{Math.round(zoom*100)}%</button>
      <Action label="Zoom in" icon={<Add/>} disabled={zoom>=3} click={()=>setZoom(Math.min(3,zoom+.25))}/>
    </div>
    <Drawer anchor="right" open={!!panel} onClose={()=>setPanel(undefined)} slotProps={{paper:{sx:{width:'min(94vw,390px)',p:2.5,overflowWrap:'anywhere'}}}}>
      <Box sx={{display:'flex',alignItems:'center',justifyContent:'space-between',mb:2}}><Typography variant="h6">{panel}</Typography>
        <Action label="Close panel" icon={<Close/>} click={()=>setPanel(undefined)}/></Box>
      {panel==='Find in chapter'&&pdf&&<Find pdf={pdf} jump={jump}/>}
      {panel==='Notes & bookmarks'&&<>
        <TextField label={`Page ${page} notes`} multiline minRows={4} value={entry.note??''} onChange={e=>update({note:e.target.value})} helperText="Saved for this account in this browser."/>
        {entry.ink?.map((h,i)=><Box key={i} sx={{my:1,p:1,bgcolor:'action.hover'}}>{h.text}
          <Action label="Remove highlight" icon={<DeleteOutlined/>} click={()=>update({ink:entry.ink?.filter((_,j)=>i!==j)})}/></Box>)}
        <Typography sx={{mt:3,mb:1,fontWeight:700}}>Saved in this chapter</Typography>
        {!pages.length&&'Bookmark a page, highlight text or write a note to see it here.'}
        {pages.map(([n,v])=><ListItemButton key={n} sx={{display:'block',flexGrow:0}} onClick={()=>jump(+n)}>
          <b>Page {n} {v.bookmark?'· Bookmarked':''}</b><br/>{(v.note||v.ink?.[0]?.text)?.slice(0,120)}
        </ListItemButton>)}
      </>}
      {panel==='Study tools'&&tools?.(file,page,selected?.text??entry.ink?.at(-1)?.text??entry.note??'')}
      <Button sx={{mt:2}} onClick={()=>setPanel(undefined)}>Back to page {page}</Button>
    </Drawer>
  </section>;
}
