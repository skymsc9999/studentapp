import { resolve } from 'node:path';

// Keep the library outside versioned deployments when a storage path is supplied.
export const ASSETS_DIR = resolve(process.env.ASSETS_DIR?.trim() || 'assets');

// Shared NCERT book registry. Each book lives at assets/<dir>/<dir>dd/ with
// chapter PDFs named <prefix><part><2-digit chapter>.pdf (e.g. keph208).
export interface BookDef {
  dir: string;
  subject: string;
  level: string;
  part?: string;
  // Chapter numbers in part-2 files continue from part 1 (e.g. keph201 -> ch. 8).
  part2Offset?: number;
}

export const BOOKS: BookDef[] = [
  { dir: 'keph1', subject: 'Physics', level: 'Class XI', part: 'Part 1' },
  { dir: 'keph2', subject: 'Physics', level: 'Class XI', part: 'Part 2', part2Offset: 7 },
  { dir: 'kech1', subject: 'Chemistry', level: 'Class XI', part: 'Part 1' },
  { dir: 'kech2', subject: 'Chemistry', level: 'Class XI', part: 'Part 2', part2Offset: 6 },
  { dir: 'kebo1', subject: 'Biology', level: 'Class XI' },
  { dir: 'leph1', subject: 'Physics', level: 'Class XII', part: 'Part 1' },
  { dir: 'leph2', subject: 'Physics', level: 'Class XII', part: 'Part 2', part2Offset: 8 },
  { dir: 'lech1', subject: 'Chemistry', level: 'Class XII', part: 'Part 1' },
  { dir: 'lech2', subject: 'Chemistry', level: 'Class XII', part: 'Part 2', part2Offset: 5 },
  { dir: 'lebo1', subject: 'Biology', level: 'Class XII' },
];

export const CHAPTER_FILE_RE = /^[a-z]{4}\d{3}\.pdf$/i;

export function chapterFromFile(name: string, book: BookDef): number {
  const m = name.match(/^[a-z]{4}(\d)(\d{2})\.pdf$/i);
  if (!m) return 0;
  const part = Number(m[1]);
  const n = Number(m[2]);
  return part === 2 ? n + (book.part2Offset ?? 0) : n;
}
