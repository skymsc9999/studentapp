import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { constants } from 'node:fs';
import { access, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ASSETS_DIR, BOOKS, CHAPTER_FILE_RE, chapterFromFile } from '../books.js';

export interface PdfFileEntry {
  file: string;
  book: string;
  subject: string;
  level: string;
  part?: string;
  chapter: number;
  title: string;
}

const TITLES_FILE = join(ASSETS_DIR, 'pdf-titles.json');
const books = BOOKS.map(book => ({
  book,
  dir: join(ASSETS_DIR, book.dir, `${book.dir}dd`),
}));

@Injectable()
export class PdfService {
  private readonly logger = new Logger(PdfService.name);
  private titles: Record<string, string> | null = null;

  private async loadTitles(): Promise<Record<string, string>> {
    if (this.titles) return this.titles;
    let parsed: Record<string, string> = {};
    try {
      parsed = JSON.parse(await readFile(TITLES_FILE, 'utf8'));
    } catch {
      return {}; // Retry on the next request if the library is still uploading.
    }
    this.titles = parsed;
    return parsed;
  }

  async listFiles(): Promise<PdfFileEntry[]> {
    const titles = await this.loadTitles();

    const entries: PdfFileEntry[] = [];
    for (const { book, dir } of books) {
      let files: string[];
      try {
        files = await readdir(dir);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          this.logger.warn(`Cannot read ${dir}: ${String(error)}`);
        }
        continue;
      }
      for (const f of files) {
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

    if (!entries.length) this.logger.warn(`No NCERT chapter PDFs found under ${ASSETS_DIR}`);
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
    for (const { dir } of books) {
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
