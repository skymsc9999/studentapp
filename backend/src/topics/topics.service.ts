import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { readdir, readFile, writeFile, access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join, resolve } from 'node:path';
import { extractText } from 'unpdf';
import { BOOKS, CHAPTER_FILE_RE, chapterFromFile } from '../books.js';
import {
  chapterNumberFromFile,
  parseChapterText,
  ParsedChapter,
} from './topics.parser.js';

export interface Topic {
  kind: 'chapter' | 'section';
  chapter: number;
  chapterTitle: string;
  number?: string;
  title: string;
  excerpt?: string;
}

export interface TopicsResult {
  book: string;
  topics: Topic[];
}

export interface LibrarySection {
  number: string;
  title: string;
}

export interface LibraryChapter {
  chapter: number;
  title: string;
  sections: LibrarySection[];
}

export interface LibraryBook {
  dir: string;
  subject: string;
  level: string;
  part?: string;
  chapters: LibraryChapter[];
}

export interface LibraryTopicsResult {
  books: LibraryBook[];
}

const ASSETS_DIR = resolve(process.cwd(), 'assets');
const CACHE_FILE = join(ASSETS_DIR, 'topics.json');
const LIBRARY_CACHE_FILE = join(ASSETS_DIR, 'topics-library.json');
const TITLES_FILE = join(ASSETS_DIR, 'pdf-titles.json');

@Injectable()
export class TopicsService implements OnModuleInit {
  private readonly logger = new Logger(TopicsService.name);
  private result: TopicsResult | null = null;
  private libraryResult: LibraryTopicsResult | null = null;

  async onModuleInit() {
    try {
      await access(CACHE_FILE, constants.R_OK);
      this.result = JSON.parse(await readFile(CACHE_FILE, 'utf8'));
      this.logger.log(`Loaded ${this.result?.topics.length} topics from cache`);
    } catch {
      // No cache yet; topics are parsed lazily on first request.
    }
    try {
      this.libraryResult = JSON.parse(
        await readFile(LIBRARY_CACHE_FILE, 'utf8'),
      );
      this.logger.log(
        `Loaded library topics for ${this.libraryResult?.books.length} books from cache`,
      );
    } catch {
      // No library cache yet; parsed lazily on first request.
    }
  }

  async getTopics(): Promise<TopicsResult> {
    if (!this.result) {
      this.result = await this.parseAll();
      await writeFile(CACHE_FILE, JSON.stringify(this.result, null, 2)).catch(
        (e) => this.logger.warn(`Could not write topics cache: ${e.message}`),
      );
    }
    return this.result;
  }

  private async parseAll(): Promise<TopicsResult> {
    const files: string[] = [];
    for (const part of ['keph1', 'keph2']) {
      const dir = join(ASSETS_DIR, part, `${part}dd`);
      try {
        for (const f of await readdir(dir)) {
          if (/^keph\d{3}\.pdf$/i.test(f)) files.push(join(dir, f));
        }
      } catch {
        // Part directory missing — skip it.
      }
    }
    files.sort();

    const chapters: ParsedChapter[] = [];
    for (const file of files) {
      const data = new Uint8Array(await readFile(file));
      const { text } = await extractText(data, { mergePages: true });
      const raw = Array.isArray(text) ? text.join('\n') : String(text);
      chapters.push(parseChapterText(raw, chapterNumberFromFile(file)));
    }

    chapters.sort((a, b) => a.chapter - b.chapter);

    const topics: Topic[] = [];
    for (const ch of chapters) {
      topics.push({
        kind: 'chapter',
        chapter: ch.chapter,
        chapterTitle: ch.title,
        title: ch.title,
      });
      for (const s of ch.sections) {
        topics.push({
          kind: 'section',
          chapter: ch.chapter,
          chapterTitle: ch.title,
          number: s.number,
          title: s.title,
          excerpt: s.excerpt,
        });
      }
    }

    return { book: 'Physics — Class XI (NCERT)', topics };
  }

  async getLibraryTopics(): Promise<LibraryTopicsResult> {
    if (!this.libraryResult) {
      this.libraryResult = await this.parseLibrary();
      await writeFile(
        LIBRARY_CACHE_FILE,
        JSON.stringify(this.libraryResult),
      ).catch((e) =>
        this.logger.warn(`Could not write library topics cache: ${e.message}`),
      );
    }
    return this.libraryResult;
  }

  private async loadChapterTitles(): Promise<Record<string, string>> {
    try {
      return JSON.parse(await readFile(TITLES_FILE, 'utf8'));
    } catch {
      return {};
    }
  }

  private async parseLibrary(): Promise<LibraryTopicsResult> {
    const titles = await this.loadChapterTitles();
    const books: LibraryBook[] = [];

    for (const book of BOOKS) {
      const dir = join(ASSETS_DIR, book.dir, `${book.dir}dd`);
      let files: string[];
      try {
        files = (await readdir(dir)).filter((f) => CHAPTER_FILE_RE.test(f));
      } catch {
        continue;
      }
      files.sort();

      const chapters: LibraryChapter[] = [];
      for (const file of files) {
        const chapter = chapterFromFile(file, book);
        try {
          const data = new Uint8Array(await readFile(join(dir, file)));
          const { text } = await extractText(data, { mergePages: true });
          const raw = Array.isArray(text) ? text.join('\n') : String(text);
          const parsed = parseChapterText(raw, chapter);
          const title =
            parsed.title !== `Chapter ${chapter}`
              ? parsed.title
              : (titles[file] ?? parsed.title);
          chapters.push({
            chapter,
            title,
            sections: parsed.sections.map((s) => ({
              number: s.number,
              title: s.title,
            })),
          });
        } catch (e) {
          this.logger.warn(`Skipping ${file}: ${e}`);
        }
      }

      chapters.sort((a, b) => a.chapter - b.chapter);
      books.push({
        dir: book.dir,
        subject: book.subject,
        level: book.level,
        part: book.part,
        chapters,
      });
    }

    return { books };
  }
}
