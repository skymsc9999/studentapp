import { Injectable, NotFoundException } from '@nestjs/common';
import { constants } from 'node:fs';
import { access, readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { BOOKS, CHAPTER_FILE_RE, chapterFromFile } from '../books.js';
import type { BookDef } from '../books.js';

export interface PdfFileEntry {
  file: string;
  book: string;
  subject: string;
  level: string;
  part?: string;
  chapter: number;
  title: string;
}

const ASSETS_DIR = resolve(process.cwd(), 'assets');
const TITLES_FILE = join(ASSETS_DIR, 'pdf-titles.json');

@Injectable()
export class PdfService {
  private chapterDirs: { book: BookDef; dir: string }[] | null = null;
  private titles: Record<string, string> | null = null;

  private async findChapterDirs(): Promise<{ book: BookDef; dir: string }[]> {
    if (this.chapterDirs) return this.chapterDirs;
    const dirs: { book: BookDef; dir: string }[] = [];
    for (const book of BOOKS) {
      const dir = join(ASSETS_DIR, book.dir, `${book.dir}dd`);
      try {
        await readdir(dir);
        dirs.push({ book, dir });
      } catch {
        // Book directory missing — skip it.
      }
    }
    this.chapterDirs = dirs;
    return dirs;
  }

  private async loadTitles(): Promise<Record<string, string>> {
    if (this.titles) return this.titles;
    let parsed: Record<string, string> = {};
    try {
      parsed = JSON.parse(await readFile(TITLES_FILE, 'utf8'));
    } catch {
      // No titles file yet — fall back to "Chapter N".
    }
    this.titles = parsed;
    return parsed;
  }

  async listFiles(): Promise<PdfFileEntry[]> {
    const dirs = await this.findChapterDirs();
    const titles = await this.loadTitles();

    const entries: PdfFileEntry[] = [];
    for (const { book, dir } of dirs) {
      for (const f of await readdir(dir)) {
        if (!CHAPTER_FILE_RE.test(f)) continue;
        const chapter = chapterFromFile(f, book);
        entries.push({
          file: f,
          book: book.dir,
          subject: book.subject,
          level: book.level,
          part: book.part,
          chapter,
          title: titles[f] ?? `Chapter ${chapter}`,
        });
      }
    }

    return entries.sort((a, b) => {
      const ba = BOOKS.findIndex((x) => x.dir === a.book);
      const bb = BOOKS.findIndex((x) => x.dir === b.book);
      return ba - bb || a.chapter - b.chapter;
    });
  }

  async getFilePath(name: string): Promise<string> {
    if (!CHAPTER_FILE_RE.test(name)) {
      throw new NotFoundException('Unknown PDF file');
    }
    for (const { dir } of await this.findChapterDirs()) {
      const path = join(dir, name);
      try {
        await access(path, constants.R_OK);
        return path;
      } catch {
        // try next directory
      }
    }
    throw new NotFoundException(`PDF "${name}" not found`);
  }
}
