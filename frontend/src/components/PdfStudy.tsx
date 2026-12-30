import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, Divider, FormControlLabel, Stack, TextField, Typography } from '@mui/material';
import { MenuBook as MenuBookIcon } from '@mui/icons-material';
import type { PdfFileEntry } from '../api';
import { ChapterPicker } from './StudyProvider';
import { clock, mistakes, useStudy, type Chapter } from './study';

type Run = (path?: string, body?: object, method?: string) => Promise<boolean>;
type Reading = { start: string; seconds: number };
const readKey = (uid: number, file: string) => `ncert:${uid}:read:${file}`;
const chapterKey = (uid: number, file: string) => `ncert:${uid}:chapter:${file}`;

const loadRead = (key: string): Reading =>
  JSON.parse(localStorage.getItem(key) ?? 'null') ?? { start: new Date().toISOString(), seconds: 0 };
const saveRead = (key: string, value: Reading) => localStorage.setItem(key, JSON.stringify(value));

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Match an open NCERT file to the canonical chapter in the study catalogue. */
export function matchChapter(file: PdfFileEntry, chapters: Chapter[]) {
  const level = /xii/i.test(file.level) ? 12 : 11;
  const pool = chapters.filter(c => c.subject === file.subject && c.class_level === level);
  const target = norm(file.title);
  return (
    pool.find(c => norm(c.name) === target) ??
    pool.find(c => norm(c.name).startsWith(target) || target.startsWith(norm(c.name))) ??
    pool.find(c => {
      const name = norm(c.name);
      return name.includes(target) || target.includes(name);
    })
  );
}

/**
 * Log accumulated reading time once, exactly once. The server deduplicates on
 * request id (`focus:${start}`), so retrying the same interval cannot double count.
 * Only a successful response advances the interval start.
 */
export async function flushReading(
  run: Run,
  uid: number,
  file: string,
  chapterId: number | undefined,
) {
  const key = readKey(uid, file);
  const state = loadRead(key);
  const minutes = Math.min(720, Math.floor(state.seconds / 60));
  if (minutes < 1 || !chapterId) return { minutes: 0, ok: false };
  const ok = await run('/sessions', {
    chapterId,
    activity: 'Passive',
    minutes,
    start: state.start,
  });
  if (ok) {
    const latest = loadRead(key);
    saveRead(key, {
      start: new Date(Date.parse(state.start) + minutes * 60000).toISOString(),
      seconds: Math.max(0, latest.seconds - minutes * 60),
    });
  }
  return { minutes, ok };
}

const chosenChapter = (uid: number, file: string, auto: Chapter | undefined, chapters: Chapter[]) => {
  const saved = Number(localStorage.getItem(chapterKey(uid, file)));
  return chapters.find(c => c.id === saved) ?? auto ?? chapters[0];
};

/** Toolbar chip: live reading clock, pauses on hidden tabs, saves on unmount. */
export function PdfClock({ userId, file }: { userId: number; file: PdfFileEntry }) {
  const { data, run } = useStudy();
  const key = readKey(userId, file.file);
  const auto = useMemo(() => matchChapter(file, data.chapters), [file, data.chapters]);
  const [state, setState] = useState<Reading>(() => loadRead(key));
  const flushRef = useRef<() => void>(() => {});
  flushRef.current = () => {
    const target = chosenChapter(userId, file.file, auto, data.chapters);
    void flushReading(run, userId, file.file, target?.id);
  };
  useEffect(() => {
    saveRead(key, state);
  }, [key, state]);
  useEffect(() => {
    const tick = setInterval(() => {
      if (!document.hidden) setState(s => ({ ...s, seconds: s.seconds + 1 }));
    }, 1000);
    const flush = () => flushRef.current();
    window.addEventListener('beforeunload', flush);
    return () => {
      clearInterval(tick);
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, [key]);
  return (
    <Chip
      size="small"
      variant="outlined"
      icon={<MenuBookIcon fontSize="small" />}
      label={clock(state.seconds)}
      title={auto ? `Reading time · counts toward ${auto.name}` : 'Reading time · pick a chapter in Study tools'}
    />
  );
}

/** Drawer panel: chapter link, reading-time save and NCERT-line error entry. */
export function PdfStudyTools({ userId, file, page, quote }: {
  userId: number;
  file: PdfFileEntry;
  page: number;
  quote: string;
}) {
  const { data, busy, run } = useStudy();
  const auto = useMemo(() => matchChapter(file, data.chapters), [file, data.chapters]);
  const [chapterId, setChapterId] = useState(
    () => chosenChapter(userId, file.file, auto, data.chapters)?.id ?? 0,
  );
  const [summary, setSummary] = useState(quote.slice(0, 1800));
  const [correction, setCorrection] = useState(
    `Re-read "${file.title}" around page ${page} and mark the line in my NCERT copy.`,
  );
  const [note, setNote] = useState('');
  const [reading, setReading] = useState<Reading>(() => loadRead(readKey(userId, file.file)));
  const selected = data.chapters.find(c => c.id === chapterId) ?? data.chapters[0];
  const minutes = Math.floor(reading.seconds / 60);
  useEffect(() => {
    const id = setInterval(() => setReading(loadRead(readKey(userId, file.file))), 5000);
    return () => clearInterval(id);
  }, [userId, file.file]);
  if (!selected) return <Alert severity="warning">The syllabus catalogue is still loading.</Alert>;
  function pick(id: number) {
    setChapterId(id);
    localStorage.setItem(chapterKey(userId, file.file), String(id));
  }
  async function saveError() {
    const ok = await run('/errors', {
      chapterId: selected.id,
      summary: summary.trim() || `Missed NCERT line in "${file.title}" (page ${page})`,
      type: 'NCERT_Line',
      correction: correction.trim(),
    });
    setNote(ok ? 'Saved to your Error Log for spaced review.' : '');
  }
  async function saveReading() {
    const result = await flushReading(run, userId, file.file, selected.id);
    setReading(loadRead(readKey(userId, file.file)));
    setNote(result.ok ? `${result.minutes} min of reading added to your study log.` : '');
  }
  return (
    <Stack spacing={2.5}>
      {auto ? (
        <Alert severity="success">
          Linked to <b>{auto.name}</b> · {auto.subject} Class {auto.class_level}
        </Alert>
      ) : (
        <Alert severity="warning">
          No NEET syllabus chapter matches this book section. Pick one to save progress.
        </Alert>
      )}
      <ChapterPicker id={selected.id} change={pick} disabled={busy} />
      <Divider textAlign="left">Reading time</Divider>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Typography variant="h5" sx={{ fontVariantNumeric: 'tabular-nums' }}>
          {clock(reading.seconds)}
        </Typography>
        <Button
          size="small"
          variant="contained"
          disabled={busy || minutes < 1}
          onClick={() => void saveReading()}
        >
          Log {minutes} min
        </Button>
      </Box>
      <Typography variant="body2" color="text.secondary">
        Counts as a Passive session for {selected.name}. It is saved automatically when you switch
        chapters or leave the reader; the server ignores repeats of the same interval.
      </Typography>
      <Divider textAlign="left">{mistakes.NCERT_Line}</Divider>
      <TextField
        label="NCERT line you missed"
        multiline
        minRows={3}
        value={summary}
        onChange={e => setSummary(e.target.value)}
        helperText={quote ? 'Prefilled from your selection or last highlight.' : 'Select text on the page to prefill.'}
      />
      <TextField
        label="Correction / action"
        multiline
        minRows={2}
        value={correction}
        onChange={e => setCorrection(e.target.value)}
      />
      <Button variant="contained" disabled={busy} onClick={() => void saveError()}>
        Save to Error Log
      </Button>
      {!!selected.initial_date || (
        <FormControlLabel
          control={<Checkbox disabled={busy} onChange={() => void run(`/chapters/${selected.id}`, { complete: true }, 'PATCH')} />}
          label="First full study done — schedule spaced revisions"
        />
      )}
      {note && <Alert severity="success" onClose={() => setNote('')}>{note}</Alert>}
    </Stack>
  );
}
