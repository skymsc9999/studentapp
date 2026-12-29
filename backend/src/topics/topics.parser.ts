export interface ParsedSection {
  number: string;
  title: string;
  excerpt: string;
}

export interface ParsedChapter {
  chapter: number;
  title: string;
  sections: ParsedSection[];
}

interface HeadingCandidate {
  title: string;
  pos: number;
}

const SMALL_WORDS = new Set([
  'A', 'AN', 'AND', 'AS', 'AT', 'BY', 'FOR', 'FROM', 'IN', 'OF', 'ON', 'THE', 'TO', 'WITH',
]);

const ACRONYMS = new Set(['SI', 'CGS', 'FPS', 'MKS', 'BIPM', 'SHM', 'KE', 'PE']);

const HEADING_RE = /^(\d{1,2})\.(\d{1,2})\s+(.{3,80})$/;
const MAX_SECTION_MINOR = 30;
const TOC_ZONE_FRACTION = 0.5;
const EXCERPT_MAX_CHARS = 3500;
const EXCERPT_MAX_LINES = 60;

// Symbol-font text comes through as PUA codepoints U+F0xx whose low byte is ASCII.
function decodeSymbolFont(text: string): string {
  return text.replace(/[\uF000-\uF0FF]/g, (ch) => {
    const code = ch.charCodeAt(0) - 0xf000;
    return code >= 32 && code <= 126 ? String.fromCharCode(code) : ch;
  });
}

function isCapsLine(line: string): boolean {
  const letters = line.replace(/[^A-Za-z]/g, '');
  return letters.length > 0 && letters === letters.toUpperCase();
}

function toTitleCase(text: string): string {
  let first = true;
  return text
    .toLowerCase()
    .split(/(\s+|,)/)
    .map((word) => {
      if (/^\s|^,/.test(word) || word === '') return word;
      const upper = word.toUpperCase();
      if (first) {
        first = false;
        if (ACRONYMS.has(upper)) return upper;
        return word.charAt(0).toUpperCase() + word.slice(1);
      }
      if (SMALL_WORDS.has(upper)) return word.toLowerCase();
      if (ACRONYMS.has(upper)) return upper;
      if (/^\d/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join('');
}

function normalizeHeading(raw: string): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().replace(/[,;:]$/, '');
  return isCapsLine(cleaned) ? toTitleCase(cleaned) : cleaned;
}

// Page furniture and exercise text that extraction glues onto a heading.
const JUNK_MARKER =
  /(?:\b(?:summary|points\s+to\s+ponder|exercises?|answers?|physics\s*\d+)\b|reprint\s*\d{4}-\d{2})/i;
const TRAILING_CONNECTOR = /\b(?:and|of|the|its|for|in|on|a|an|to|by|with|from|at|as)$/i;

// Some books (e.g. Class XII Chemistry) render each glyph run several times,
// producing "1.11.11.11.11.1 Types ofTypes of...". Collapse exact repeats.
function collapseRepeats(s: string): string {
  let out = '';
  let i = 0;
  while (i < s.length) {
    let bestLen = 0;
    let bestUnit = '';
    for (let p = 2; p <= 60 && i + p * 3 <= s.length; p++) {
      const unit = s.slice(i, i + p);
      let k = 1;
      while (s.startsWith(unit, i + k * p)) k++;
      if (k >= 3 && k * p > bestLen) {
        bestLen = k * p;
        bestUnit = unit;
      }
    }
    if (bestLen) {
      out += bestUnit;
      i += bestLen;
    } else {
      out += s[i];
      i++;
    }
  }
  return out;
}

// Exercise/intext questions start with imperative verbs; real section
// headings are noun phrases.
const EXERCISE_VERB =
  /^(?:write|calculate|arrange|draw|give|predict|balance|how|what|which|find|state|name|convert|identify|estimate|determine|suggest|illustrate|mention|define|differentiate|account|derive|obtain|verify|prove|construct|sketch|show|indicate|label|fill|choose|select|explain|describe|compare|discuss|list|answer)\b/i;

function hasCaseArtifacts(title: string): boolean {
  return /[a-z][A-Z]/.test(title);
}

// Fix font-artefact casing like "meaSUrement" / "DeveloPments leaDing".
function fixCaseArtifacts(title: string): string {
  const words = title.split(/(\s+)/);
  let first = true;
  return words
    .map((w) => {
      if (/^\s+$/.test(w) || w === '') return w;
      let word = w;
      if (hasCaseArtifacts(word)) {
        word = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      }
      const upper = word.toUpperCase();
      if (!first && SMALL_WORDS.has(upper)) return word.toLowerCase();
      first = false;
      return word;
    })
    .join('');
}

function cleanupSectionTitle(title: string): string {
  let t = title.split(JUNK_MARKER)[0].trim();
  if (hasCaseArtifacts(t)) t = fixCaseArtifacts(t);
  // Collapse trailing glyph runs like "Werner’ssssss" -> "Werner’s".
  t = t.replace(/(.)\1{2,}$/u, '$1');
  while (TRAILING_CONNECTOR.test(t)) {
    t = t.replace(TRAILING_CONNECTOR, '').trim();
  }
  t = t.replace(/[,;:\s]+$/, '');
  // Require at least 3 letters — rejects equation junk like "X ® Y".
  const letters = t.match(/[A-Za-z]/g)?.length ?? 0;
  return letters >= 3 ? t : '';
}

export function chapterNumberFromFile(name: string): number {
  const base = name.split(/[\\/]/).pop() ?? name;
  const m = base.match(/^keph(\d)(\d{2})\.pdf$/i);
  if (!m) return 0;
  const n = Number(m[2]);
  return m[1] === '1' ? n : n + 7;
}

// Short fragment lines that continue a heading wrapped across lines.
function isContinuation(line: string, capsOnly: boolean): boolean {
  return (
    !!line &&
    !/^\d/.test(line) &&
    !HEADING_RE.test(line) &&
    line.length <= 60 &&
    !/[.!?]$/.test(line) &&
    (!capsOnly || isCapsLine(line))
  );
}

function mergeContinuation(
  lines: string[],
  start: number,
  heading: string,
  capsOnly: boolean,
): { title: string; end: number } {
  let title = heading;
  let end = start;
  for (let j = start + 1; j < Math.min(start + 3, lines.length); j++) {
    if (!isContinuation(lines[j], capsOnly)) break;
    // For title-case headings, only merge a lowercase wrap fragment
    // ("... of" + "units") so body text isn't glued on.
    if (!capsOnly && !/^[a-z]/.test(lines[j])) break;
    title += ' ' + lines[j];
    end = j;
  }
  return { title, end };
}

function extractExcerpt(
  lines: string[],
  startPos: number,
  endPos: number,
): string {
  const out: string[] = [];
  let chars = 0;
  const limit = Math.min(endPos, startPos + EXCERPT_MAX_LINES);
  for (let i = startPos + 1; i < limit; i++) {
    const line = lines[i];
    if (JUNK_MARKER.test(line)) break;
    if (!line) continue;
    out.push(line);
    chars += line.length + 1;
    if (chars >= EXCERPT_MAX_CHARS) break;
  }
  const text = out.join(' ').replace(/\s+/g, ' ').trim();
  const cut = text.lastIndexOf('. ', EXCERPT_MAX_CHARS);
  return cut > EXCERPT_MAX_CHARS / 2
    ? text.slice(0, cut + 1)
    : text.slice(0, EXCERPT_MAX_CHARS);
}

export function parseChapterText(text: string, chapter: number): ParsedChapter {
  const t = decodeSymbolFont(text);
  const lines = t.split('\n').map((l) => collapseRepeats(l.trim()));

  // Chapter title: the caps line(s) right after the "CHAPTER <word>" marker.
  let title = `Chapter ${chapter}`;
  const marker = lines.findIndex((l) => /^CHAPTER\s+[A-Z0-9]+$/i.test(l));
  if (marker !== -1) {
    const parts: string[] = [];
    for (let i = marker + 1; i < lines.length && parts.length < 3; i++) {
      const line = lines[i];
      if (!line) continue;
      if (!isCapsLine(line)) break;
      if (/^\d/.test(line)) break;
      parts.push(line);
      if (parts.join(' ').length > 90) break;
    }
    if (parts.length) title = normalizeHeading(parts.join(' '));
  }

  // Real sections appear as ALL-CAPS body headings, title-case body headings,
  // or entries in the chapter's table of contents (start of the chapter).
  // Exercise questions are long sentences near the end, so they never qualify.
  const capsMap = new Map<string, HeadingCandidate>();
  const tocMap = new Map<string, HeadingCandidate>();
  const bodyMap = new Map<string, HeadingCandidate>();
  const tocLimit = Math.floor(lines.length * TOC_ZONE_FRACTION);

  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(HEADING_RE);
    if (!m) continue;
    const major = Number(m[1]);
    const minor = Number(m[2]);
    if (major > 20 || minor === 0 || minor > MAX_SECTION_MINOR) continue;
    const number = `${m[1]}.${m[2]}`;
    const heading = m[3].trim();
    if (!/^[A-Z(]/.test(heading) || /[.!?]$/.test(heading)) continue;
    if (EXERCISE_VERB.test(heading)) continue;

    if (isCapsLine(heading)) {
      if (capsMap.has(number)) continue;
      const merged = mergeContinuation(lines, i, heading, true);
      capsMap.set(number, { title: merged.title, pos: i });
      i = merged.end;
    } else if (heading.length <= 55 && !heading.includes('?')) {
      const merged = mergeContinuation(lines, i, heading, false);
      const candidate = { title: merged.title, pos: i };
      if (i < tocLimit) {
        if (!tocMap.has(number)) tocMap.set(number, candidate);
      } else if (!capsMap.has(number) && !bodyMap.has(number)) {
        bodyMap.set(number, candidate);
      }
      i = merged.end;
    }
  }

  // A section's position for excerpt extraction: prefer the body heading
  // (caps or title-case), fall back to the TOC entry.
  const numbers = new Set([...capsMap.keys(), ...tocMap.keys()]);
  const resolved = [...numbers]
    .sort((a, b) => {
      const [a1, a2] = a.split('.').map(Number);
      const [b1, b2] = b.split('.').map(Number);
      return a1 - b1 || a2 - b2;
    })
    .map((number) => {
      const body = capsMap.get(number) ?? bodyMap.get(number);
      const toc = tocMap.get(number);
      const pos = body?.pos ?? toc?.pos ?? 0;
      return { number, pos, rawTitle: toc?.title ?? body?.title ?? '' };
    });

  const sections: ParsedSection[] = resolved.map((s, idx) => {
    const nextPos = resolved[idx + 1]?.pos ?? lines.length;
    return {
      number: s.number,
      title: cleanupSectionTitle(normalizeHeading(s.rawTitle)),
      excerpt: extractExcerpt(lines, s.pos, nextPos),
    };
  }).filter((s) => s.title.length >= 3);

  return { chapter, title, sections };
}
