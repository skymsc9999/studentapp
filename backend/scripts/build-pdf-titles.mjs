// One-off script: extract chapter titles from every NCERT chapter PDF and
// write assets/pdf-titles.json ({ "keph101.pdf": "Units and Measurement", ... }).
// Run from backend/:  node scripts/build-pdf-titles.mjs
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { extractText } from 'unpdf';

const ASSETS = resolve(process.cwd(), 'assets');
const BOOKS = [
  'keph1', 'keph2', 'kech1', 'kech2', 'kebo1',
  'leph1', 'leph2', 'lech1', 'lech2', 'lebo1',
];
const FILE_RE = /^[a-z]{4}\d{3}\.pdf$/i;

const SMALL_WORDS = new Set([
  'A', 'AN', 'AND', 'AS', 'AT', 'BY', 'FOR', 'FROM', 'IN', 'OF', 'ON', 'THE', 'TO', 'WITH',
]);
const TRAILING_CONNECTOR = /\b(?:and|of|the|its|for|in|on|a|an|to|by|with|from|at|as)$/i;
const JUNK = /reprint\s*\d{4}-\d{2}|ncert|(?:^|\s)(?:unit|chapter|theory|biology|chemistry|physics|summary|exercise|answers?)\s*$/i;
const GENERIC = new Set([
  'unit', 'chapter', 'theory', 'biology', 'chemistry', 'physics',
  'summary', 'exercise', 'exercises', 'answers', 'reprint',
]);

function decodeSymbolFont(text) {
  return text.replace(/[\uF000-\uF0FF]/g, (ch) => {
    const code = ch.charCodeAt(0) - 0xf000;
    return code >= 32 && code <= 126 ? String.fromCharCode(code) : ch;
  });
}

function isCapsLine(line) {
  const letters = line.replace(/[^A-Za-z]/g, '');
  return letters.length > 0 && letters === letters.toUpperCase();
}

function toTitleCase(text) {
  let first = true;
  return text
    .toLowerCase()
    .split(/(\s+|,)/)
    .map((word) => {
      if (/^\s|^,/.test(word) || word === '') return word;
      const upper = word.toUpperCase();
      if (first) {
        first = false;
        return word.charAt(0).toUpperCase() + word.slice(1);
      }
      if (SMALL_WORDS.has(upper)) return word.toLowerCase();
      if (/^\d/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join('');
}

function cleanTitle(t) {
  let out = t
    .replace(/\s+/g, ' ')
    .replace(/reprint\s*\d{4}-\d{2}.*/i, '')
    .replace(/[,;:]+$/, '')
    .trim();
  while (TRAILING_CONNECTOR.test(out)) {
    out = out.replace(TRAILING_CONNECTOR, '').trim();
  }
  out = out.replace(/\s{2,}/g, ' ').trim();
  if (out.length < 3) return null;
  if (GENERIC.has(out.toLowerCase())) return null;
  if (JUNK.test(out)) return null;
  return out;
}

function titleAfterMarker(lines, markerIdx, maxLines = 4) {
  const parts = [];
  for (let i = markerIdx + 1; i < lines.length && i <= markerIdx + maxLines; i++) {
    const line = lines[i];
    if (!line) continue;
    const caps = isCapsLine(line) && !/^\d/.test(line);
    // Font-artefact titles like "strUctUre of atom" (mixed case, no sentence end).
    const artefact =
      !caps &&
      /[a-z][A-Z]/.test(line) &&
      line.length <= 60 &&
      !/[.!?;:]$/.test(line) &&
      !/^\d/.test(line);
    const wantsMore = TRAILING_CONNECTOR.test(parts.join(' '));
    const shortTitle =
      !caps &&
      !artefact &&
      wantsMore &&
      /^[A-Z]/.test(line) &&
      line.length <= 45 &&
      !/[.!?:;]/.test(line);
    if (!caps && !artefact && !shortTitle) break;
    parts.push(artefact ? toTitleCase(line) : line);
    if (parts.join(' ').length > 90) break;
  }
  if (!parts.length) return null;
  return cleanTitle(parts.join(' '));
}

const PART2_OFFSETS = { keph2: 7, kech2: 6, leph2: 8, lech2: 5 };

function chapterFromName(name) {
  const m = name.match(/^([a-z]{4})(\d)(\d{2})\.pdf$/i);
  if (!m) return 0;
  const part = Number(m[2]);
  const n = Number(m[3]);
  // Book dir is prefix minus trailing part digit? No — dir names end in the
  // part digit already (keph2). Derive it from the prefix's last char.
  const bookDir = m[1] + m[2];
  return part === 2 ? n + (PART2_OFFSETS[bookDir] ?? 0) : n;
}

// Collect "Chapter N\n<title>" pairs from a book's TOC pages.
function tocPairs(lines) {
  const map = new Map();
  for (let i = 0; i < lines.length - 1; i++) {
    const m = lines[i].match(/^chapter\s+(\d{1,2})$/i);
    if (!m) continue;
    const n = Number(m[1]);
    const next = lines[i + 1];
    if (!next || next.length > 60 || /^\d/.test(next) || /[.!?]$/.test(next)) continue;
    const title = cleanTitle(toTitleCase(next));
    if (title && !map.has(n)) map.set(n, title);
  }
  return map;
}

function extractTitle(lines) {
  // Strategy 1+2: "CHAPTER <word>" or "UNIT <n>" markers. TOC entries are
  // skipped automatically because they aren't followed by a title line.
  for (const re of [/^CHAPTER\s+[A-Z0-9]+$/i, /^UNIT\s+\d+$/i]) {
    for (let i = 0; i < lines.length; i++) {
      if (!re.test(lines[i])) continue;
      const title = titleAfterMarker(lines, i);
      if (title) return title;
    }
  }

  // Strategy 3: stylised opener where the title text is duplicated
  // ("SolutionsSolutions", "Chemical KineticsChemical Kinetics").
  for (const line of lines.slice(0, 200)) {
    const l = line.trim();
    if (l.length < 6 || l.length > 120 || /\s{2,}/.test(l)) continue;
    for (let p = 3; p <= l.length / 2; p++) {
      if (l.length % p !== 0) continue;
      const unit = l.slice(0, p);
      if (l === unit.repeat(l.length / p) && /[A-Za-z]{3}/.test(unit)) {
        const title = cleanTitle(toTitleCase(unit));
        if (title) return title;
      }
    }
  }
  return null;
}

const titles = {};
for (const book of BOOKS) {
  const dir = join(ASSETS, book, `${book}dd`);
  let files;
  try {
    files = (await readdir(dir)).filter((f) => FILE_RE.test(f)).sort();
  } catch {
    continue;
  }

  // Pass A: TOC chapter->title pairs collected across the whole book.
  const toc = new Map();
  const texts = new Map();
  for (const f of files) {
    try {
      const data = new Uint8Array(await readFile(join(dir, f)));
      const { text } = await extractText(data, { mergePages: true });
      const raw = Array.isArray(text) ? text.join('\n') : String(text);
      const lines = decodeSymbolFont(raw).split('\n').map((l) => l.trim());
      texts.set(f, lines);
      for (const [n, t] of tocPairs(lines)) if (!toc.has(n)) toc.set(n, t);
    } catch {
      // skip unreadable file
    }
  }

  // Pass B: per-file title, falling back to the book TOC map.
  for (const f of files) {
    const lines = texts.get(f);
    if (!lines) continue;
    const title = extractTitle(lines) ?? toc.get(chapterFromName(f)) ?? null;
    if (title) titles[f] = title;
    console.log(`${f}: ${title ?? '(no title)'}`);
  }
}
await writeFile(join(ASSETS, 'pdf-titles.json'), JSON.stringify(titles, null, 2));
console.log(`Wrote ${Object.keys(titles).length} titles`);
