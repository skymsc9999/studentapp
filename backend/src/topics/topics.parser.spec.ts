import { describe, expect, it } from 'vitest';
import {
  chapterNumberFromFile,
  parseChapterText,
} from './topics.parser.js';

const SAMPLE = `CHAPTER ONE
UNITS AND MEASUREMENT
1.1 INTRODUCTION
Measurement of any physical quantity involves comparison
with a certain basic, arbitrarily chosen reference standard.
1.2 THE INTERNATIONAL SYSTEM OF UNITS
In earlier times scientists used different systems.
1.1 Introduction
1.2 The international system of
units
Summary
Exercises`;

describe('topics.parser', () => {
  it('derives chapter number from filename', () => {
    expect(chapterNumberFromFile('keph101.pdf')).toBe(1);
    expect(chapterNumberFromFile('keph201.pdf')).toBe(8);
    expect(chapterNumberFromFile('keph1an.pdf')).toBe(0);
  });

  it('extracts chapter title and sections', () => {
    const ch = parseChapterText(SAMPLE, 1);
    expect(ch.title).toBe('Units and Measurement');
    expect(ch.sections).toHaveLength(2);
    expect(ch.sections[0].number).toBe('1.1');
    expect(ch.sections[0].title).toBe('Introduction');
    expect(ch.sections[1].title).toBe('The International System of Units');
  });

  it('decodes Symbol-font PUA text', () => {
    const symbol = 'CHAPTER SEVEN\nGRAVITATION'.replace(
      /[A-Z]/g,
      (c) => String.fromCharCode(0xf000 + c.charCodeAt(0)),
    );
    const ch = parseChapterText(`${symbol}\n7.1 INTRODUCTION\ntext`, 7);
    expect(ch.title).toBe('Gravitation');
    expect(ch.sections[0].number).toBe('7.1');
  });
});
