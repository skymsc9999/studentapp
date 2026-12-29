// One file per class/subject. Chapter order spans both NCERT volumes.
const files = import.meta.glob<string>('./*.txt', { eager: true, query: '?raw', import: 'default' });

function parseBook(text: string) {
  return text
    .trim()
    .split(/^# /m)
    .slice(1)
    .map((chapter, index) => {
      const [title, ...lines] = chapter.trim().split(/\r?\n/);
      const topics = lines.map((line, i) => {
        // Equations may include absolute-value bars after the first two fields.
        const [name, summary, ...recall] = line.split('|');
        return { number: i + 1, name, summary, recall: recall.join('|') };
      });
      return { chapter: index + 1, title, topics };
    });
}

const books = Object.fromEntries(
  Object.entries(files).map(([path, text]) => [path.slice(2, -4), parseBook(text)]),
);

export const supplements = books.extra;

export const sheetId = (dir: string, chapter: number, number: number) =>
  `${dir.replace(/\d+$/, '')}-${chapter}-${number}`;

const labels: Record<string, string> = {
  keph: 'Physics XI',
  leph: 'Physics XII',
  kech: 'Chemistry XI',
  lech: 'Chemistry XII',
  kebo: 'Biology XI',
  lebo: 'Biology XII',
  extra: 'Supplement',
};

export const sheets = Object.entries(labels).flatMap(([code, book]) =>
  books[code].flatMap((ch) =>
    ch.topics.map((topic) => ({
      ...topic,
      book,
      chapter: ch.chapter,
      title: ch.title,
      id: sheetId(code, ch.chapter, topic.number),
    })),
  ),
);

export function getReference(dir: string, chapter: number) {
  return books[dir.replace(/\d+$/, '')]?.at(chapter - 1);
}
