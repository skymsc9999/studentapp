import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  IconButton,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  CheckCircleRounded,
  ChevronLeftRounded,
  ChevronRightRounded,
  ReplayRounded,
  TimerOutlined,
} from '@mui/icons-material';
import { api, type Revision } from '../api';
import { sheets } from '../reference';
import {
  blank,
  due,
  guidance,
  intervals,
  label,
  questions,
  todayISO,
  type Sheet,
} from '../reference/revision';

const card = {
  p: { xs: 2, md: 2.5 },
  borderRadius: 4,
  boxShadow: '0 2px 8px #20203006',
  overflowWrap: 'anywhere',
};
const title = { fontSize: 17, fontWeight: 750, mb: 1.5 };
const row = { display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' };
const sheetLabel = (s: Sheet) => `${s.name} · ${s.book} · ${s.chapter}.${s.number}`;
const filters = ['All', 'Due', 'Retry', 'High priority', 'Learning', 'Needs revision', 'Completed'];
type Save = (patch: Partial<Revision>) => void;

export default function SheetsPage({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [records, setRecords] = useState<Record<string, Revision>>();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState('All');
  const [book, setBook] = useState('All subjects');
  const [today, setToday] = useState(todayISO);
  const [reload, setReload] = useState(0);
  const pending = useRef(Promise.resolve());
  const unsaved = useRef(new Map<string, Revision>());
  useEffect(() => {
    let active = true;
    api
      .getRevision()
      .then((data) => {
        if (active) setRecords(data);
      })
      .catch(() => {
        if (active) setError('Could not load your workbook.');
      });
    const clock = setInterval(() => setToday(todayISO()), 60000);
    return () => {
      active = false;
      clearInterval(clock);
    };
  }, [reload]);
  if (!records)
    return error ? (
      <Alert
        severity="error"
        action={
          <Button
            onClick={() => {
              setError('');
              setReload(reload + 1);
            }}
          >
            Retry
          </Button>
        }
      >
        {error}
      </Alert>
    ) : (
      <CircularProgress aria-label="Loading revision sheets" />
    );

  const sheet = sheets.find((s) => s.id === selected) ?? sheets[0];
  const current = records[sheet.id] ?? blank;
  function flush(id: string, value: Revision) {
    setSaving(true);
    pending.current = pending.current.then(async () => {
      try {
        await api.saveRevision(id, value);
        if (unsaved.current.get(id) === value) unsaved.current.delete(id);
        if (!unsaved.current.size) {
          setSaving(false);
          setError('');
        }
      } catch {
        setError('Changes not saved. Retry before leaving.');
        setSaving(false);
      }
    });
  }
  const save: Save = (patch) => {
    const next = { ...(unsaved.current.get(sheet.id) ?? current), ...patch };
    unsaved.current.set(sheet.id, next);
    setRecords((prev) => ({ ...prev, [sheet.id]: next }));
    flush(sheet.id, next);
  };
  function matches(s: Sheet, key: string) {
    const r = records?.[s.id] ?? blank;
    const next = due(r.started, r.reviews.length);
    if (key === 'Due') return !!next && next <= today;
    if (key === 'Retry') return r.wrong.length > 0;
    if (key === 'High priority') return r.priority === 'High';
    return key === 'All' || key === r.status;
  }
  const pool = sheets.filter((s) => book === 'All subjects' || s.book === book);
  const options = pool.filter((s) => matches(s, filter));
  const index = options.indexOf(sheet);
  function select(s: Sheet) {
    onSelect(s.id);
    window.scrollTo(0, 0);
  }
  return (
    <Stack spacing={2}>
      {error && (
        <Alert
          severity="error"
          action={
            <Button onClick={() => unsaved.current.forEach((r, id) => flush(id, r))}>Retry</Button>
          }
        >
          {error}
        </Alert>
      )}
      <Card sx={card}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: '185px minmax(0,1fr) auto' },
            gap: 1.5,
          }}
        >
          <TextField
            size="small"
            select
            label="Book"
            value={book}
            onChange={(e) => {
              const name = e.target.value;
              setBook(name);
              setFilter('All');
              const first = sheets.find((s) => s.book === name);
              if (first) select(first);
            }}
          >
            {['All subjects', ...new Set(sheets.map((s) => s.book))].map((name) => (
              <MenuItem key={name} value={name}>
                {name}
              </MenuItem>
            ))}
          </TextField>
          <Autocomplete
            size="small"
            options={options}
            value={index < 0 ? null : sheet}
            getOptionLabel={sheetLabel}
            filterOptions={(list, state) =>
              list
                .filter((s) =>
                  `${sheetLabel(s)} ${s.title}`.toLowerCase().includes(state.inputValue.toLowerCase()),
                )
            }
            onChange={(_, s) => {
              if (s) select(s);
            }}
            renderInput={(params) => <TextField {...params} label="Search by chapter or topic" />}
          />
          <Box sx={row}>
            <IconButton
              aria-label="Previous sheet"
              disabled={index < 1}
              onClick={() => select(options[index - 1])}
            >
              <ChevronLeftRounded />
            </IconButton>
            {index >= 0 ? `${index + 1} / ${options.length}` : `${options.length} results`}
            <IconButton
              aria-label="Next sheet"
              disabled={index + 1 >= options.length}
              onClick={() => select(options[index + 1])}
            >
              <ChevronRightRounded />
            </IconButton>
          </Box>
        </Box>
        <Box sx={{ ...row, mt: 1.5 }}>
          {filters.map((key) => {
            const items = pool.filter((s) => matches(s, key));
            return (
              <Chip
                key={key}
                size="small"
                label={`${key} · ${items.length}`}
                color={filter === key ? 'primary' : 'default'}
                onClick={() => {
                  setFilter(key);
                  if (items.length && !items.includes(sheet)) select(items[0]);
                }}
              />
            );
          })}
          <Typography variant="caption" sx={{ ml: 'auto' }} color="text.secondary" role="status">
            {error ? 'Unsaved' : saving ? 'Saving…' : 'Autosave on'}
          </Typography>
        </Box>
      </Card>
      {index < 0 && (
        <Alert severity="info" action={<Button onClick={() => setFilter('All')}>Show all</Button>}>
          {options.length
            ? 'Select a matching topic or use Next.'
            : 'No topics in this queue. Your last sheet stays open below.'}
        </Alert>
      )}
      <Box
        key={sheet.id}
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0,1.75fr) minmax(345px,1fr)' },
          gap: 2,
          alignItems: 'start',
        }}
      >
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          <Card sx={{ ...card, backgroundImage: 'linear-gradient(125deg,#8962ff14,transparent 70%)' }}>
            <Typography variant="overline" sx={{ fontWeight: 750, color: 'primary.main' }}>
              {sheet.book} · {sheet.chapter}.{sheet.number} · {sheet.title}
            </Typography>
            <Typography variant="h4" sx={{ fontWeight: 800, letterSpacing: '-.04em', mb: 1 }}>
              {sheet.name}
            </Typography>
            <Typography sx={{ lineHeight: 1.7 }}>{sheet.summary}</Typography>
            {sheet.recall && (
              <Box
                sx={{
                  mt: 2,
                  p: 2,
                  borderLeft: '3px solid #9055f5',
                  borderRadius: 2,
                  bgcolor: 'action.hover',
                }}
              >
                <Typography variant="caption" color="text.secondary">
                  FORMULAS & KEY FACTS
                </Typography>
                {sheet.recall.split('; ').map((line) => (
                  <Typography key={line} sx={{ fontWeight: 650, my: 0.5 }}>
                    {line}
                  </Typography>
                ))}
              </Box>
            )}
            {guidance(sheet).map((line, i) => (
              <Typography key={line} variant="body2" sx={{ mt: 1.5, lineHeight: 1.6 }}>
                <b>{i ? 'Watch out: ' : 'Study tip: '}</b>
                {line}
              </Typography>
            ))}
            {sheet.id.startsWith('keph-') && <Excerpt sheet={sheet} />}
          </Card>
          <Practice sheet={sheet} progress={current} save={save} />
        </Stack>
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          <Tracker progress={current} today={today} save={save} />
          <Notebook progress={current} save={save} />
        </Stack>
      </Box>
    </Stack>
  );
}

function Excerpt({ sheet }: { sheet: Sheet }) {
  const [excerpt, setExcerpt] = useState('');
  return (
    <details
      style={{ marginTop: 14 }}
      onToggle={(e) => {
        if (!e.currentTarget.open || excerpt) return;
        api
          .getTopics()
          .then(({ topics }) =>
            setExcerpt(
              topics.find((t) => t.number === `${sheet.chapter}.${sheet.number}`)?.excerpt ||
                'See the chapter in PDF Viewer.',
            ),
          )
          .catch(() => setExcerpt('Unable to load the text.'));
      }}
    >
      <summary style={{ cursor: 'pointer' }}>NCERT excerpt</summary>
      <Typography variant="body2" sx={{ mt: 1, whiteSpace: 'pre-wrap' }}>
        {excerpt || 'Loading…'}
      </Typography>
    </details>
  );
}

type Editor = { progress: Revision; save: Save };
function Practice({ sheet, progress: r, save }: Editor & { sheet: Sheet }) {
  const quiz = questions(sheet);
  const [idx, setIdx] = useState(() => r.wrong[0] ?? 0);
  const [picked, setPicked] = useState<number>();
  const q = quiz[idx] ?? quiz[0];
  const answered = picked !== undefined;
  const correct = picked === q.answer;
  function answer(i: number) {
    if (answered) return;
    setPicked(i);
    const ok = i === q.answer;
    save({
      attempts: r.attempts + 1,
      correct: r.correct + Number(ok),
      wrong: ok ? r.wrong.filter((n) => n !== idx) : [...new Set([...r.wrong, idx])],
      status: !ok ? 'Needs revision' : r.status === 'New' ? 'Learning' : r.status,
    });
  }
  function open(n: number) {
    setIdx(n);
    setPicked(undefined);
  }
  return (
    <Card sx={card}>
      <Box sx={{ ...row, justifyContent: 'space-between', mb: 1 }}>
        <Typography sx={{ ...title, mb: 0 }}>
          Practice · {idx + 1}/{quiz.length}
        </Typography>
        <Chip
          size="small"
          label={
            r.attempts
              ? `${r.correct}/${r.attempts} correct · ${Math.round((100 * r.correct) / r.attempts)}%`
              : 'Not attempted'
          }
        />
      </Box>
      {q.source ? (
        <a
          href="https://www.rankupp.in/neet-pyq/physics/motion-in-a-plane"
          target="_blank"
          rel="noreferrer"
        >
          {q.source}
        </a>
      ) : (
        <Typography variant="caption" color="text.secondary">
          {sheet.id === 'keph-3-9' ? 'Original practice question' : 'Recall check from your topic notes'}
        </Typography>
      )}
      <Typography sx={{ fontWeight: 650, my: 1.5 }}>{q.prompt}</Typography>
      <Stack spacing={1}>
        {q.choices.map((choice, i) => (
          <Button
            key={i}
            variant="outlined"
            aria-disabled={answered}
            onClick={() => answer(i)}
            color={answered && i === q.answer ? 'success' : i === picked ? 'error' : 'inherit'}
            sx={{
              justifyContent: 'flex-start',
              textAlign: 'left',
              gap: 1.5,
              py: 1.2,
              borderRadius: 2,
              textTransform: 'none',
              borderColor: answered && (i === q.answer || i === picked) ? 'currentColor' : 'divider',
              bgcolor: answered && i === q.answer ? '#12b88614' : undefined,
            }}
          >
            <b>{'ABCD'[i]}</b>
            {choice}
          </Button>
        ))}
      </Stack>
      {answered && (
        <Alert severity={correct ? 'success' : 'warning'} sx={{ mt: 1.5 }}>
          <b>{correct ? 'Correct.' : `Answer ${'ABCD'[q.answer]}. Added to Retry.`}</b> {q.explanation}
        </Alert>
      )}
      <Box sx={{ ...row, mt: 1.5 }}>
        {r.wrong.length > 0 && (
          <Button startIcon={<ReplayRounded />} onClick={() => open(r.wrong[0])}>
            Retry mistakes ({r.wrong.length})
          </Button>
        )}
        {(answered || quiz.length > 1) && (
          <Button sx={{ ml: 'auto' }} onClick={() => open((idx + 1) % quiz.length)}>
            {idx + 1 === quiz.length ? 'Practice again' : 'Next question'}
          </Button>
        )}
      </Box>
    </Card>
  );
}

function Tracker({ progress: r, save, today }: Editor & { today: string }) {
  const [mins, setMins] = useState('15');
  const next = due(r.started, r.reviews.length);
  const finished = r.reviews.length === intervals.length;
  const settings = {
    status: ['New', 'Learning', 'Needs revision', 'Completed'],
    difficulty: ['Unset', 'Easy', 'Medium', 'Hard'],
    priority: ['Low', 'Normal', 'High'],
  };
  return (
    <Card sx={card}>
      <Typography sx={title}>My progress</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
        {Object.entries(settings).map(([key, items]) => (
          <TextField
            select
            key={key}
            size="small"
            label={key === 'priority' ? 'My priority' : key[0].toUpperCase() + key.slice(1)}
            sx={{ gridColumn: key === 'status' ? '1/-1' : 'auto' }}
            value={r[key as keyof typeof settings]}
            onChange={(e) =>
              save({
                [key]: e.target.value,
                ...(key === 'status' && e.target.value === 'Completed' && !r.started
                  ? { started: today }
                  : {}),
              })
            }
          >
            {items.map((item) => (
              <MenuItem key={item} value={item}>
                {item}
              </MenuItem>
            ))}
          </TextField>
        ))}
      </Box>
      <Box sx={{ ...row, my: 2 }}>
        <TimerOutlined fontSize="small" />
        <b>
          {Math.floor(r.minutes / 60)}h {r.minutes % 60}m
        </b>{' '}
        on this sheet
      </Box>
      <Box sx={{ ...row, mb: 1, flexWrap: 'nowrap' }}>
        <TextField
          label="Minutes"
          type="number"
          size="small"
          value={mins}
          onChange={(e) => setMins(e.target.value)}
          slotProps={{ htmlInput: { min: 1, max: 1440 } }}
        />
        <Button
          variant="outlined"
          sx={{ flexShrink: 0 }}
          disabled={!Number.isInteger(+mins) || +mins < 1 || +mins > 1440}
          onClick={() =>
            save({
              minutes: r.minutes + Number(mins),
              status: r.status === 'New' ? 'Learning' : r.status,
            })
          }
        >
          Add time
        </Button>
      </Box>
      <Typography variant="caption" color="text.secondary">
        Sheet time is separate from Study Plan logs.
      </Typography>
      <Box sx={{ ...row, mt: 2.5, mb: 1, justifyContent: 'space-between' }}>
        <Typography sx={{ ...title, mb: 0 }}>Spaced revision</Typography>
        <b>{r.reviews.length}/5</b>
      </Box>
      <LinearProgress
        variant="determinate"
        color="success"
        value={r.reviews.length * 20}
        sx={{ height: 6, borderRadius: 6, mb: 1.5 }}
      />
      <Typography variant="body2" color="text.secondary">
        {!r.started
          ? 'Start after studying. Review dates count from today (IST).'
          : finished
            ? 'Review cycle complete.'
            : `Started ${label(r.started)} · Next review ${label(next)}`}
      </Typography>
      {intervals.map((day, i) => {
        const date = due(r.started || today, i);
        return (
          <Box key={day} sx={{ ...row, py: 1, borderBottom: 1, borderColor: 'divider', fontSize: 13 }}>
            {r.reviews[i] ? (
              <CheckCircleRounded color="success" fontSize="small" />
            ) : (
              <Box
                sx={{
                  width: 12,
                  height: 12,
                  border: 2,
                  borderColor: date <= today ? 'warning.main' : 'divider',
                  borderRadius: '50%',
                  mx: 0.5,
                }}
              />
            )}
            <b>Day {day}</b>
            <span>{label(date)}</span>
            <Box sx={{ ml: 'auto', color: r.reviews[i] ? 'success.main' : 'text.secondary' }}>
              {r.reviews[i]
                ? `Done ${label(r.reviews[i])}`
                : !r.started
                  ? 'Preview'
                  : date < today
                    ? 'Overdue'
                    : date === today
                      ? 'Due today'
                      : 'Upcoming'}
            </Box>
          </Box>
        );
      })}
      {!finished && (
        <Button
          fullWidth
          variant="contained"
          disableElevation
          sx={{ mt: 2, bgcolor: '#6740cd', borderRadius: 2, textTransform: 'none' }}
          disabled={!!r.started && next > today}
          onClick={() =>
            save(
              r.started
                ? { reviews: [...r.reviews, today] }
                : { started: today, status: r.status === 'New' ? 'Learning' : r.status },
            )
          }
        >
          {!r.started
            ? 'Start revision schedule'
            : next > today
              ? `Next review · ${label(next)}`
              : `Mark day ${intervals[r.reviews.length]} reviewed`}
        </Button>
      )}
    </Card>
  );
}

function Notebook({ progress: r, save }: Editor) {
  const [draft, setDraft] = useState({ mistakes: r.mistakes, notes: r.notes });
  const commit = () => {
    if (draft.mistakes !== r.mistakes || draft.notes !== r.notes) save(draft);
  };
  return (
    <Card sx={card}>
      <Typography sx={title}>My notebook</Typography>
      <Stack spacing={2}>
        {(['mistakes', 'notes'] as const).map((key) => (
          <TextField
            key={key}
            multiline
            minRows={2}
            fullWidth
            size="small"
            label={key === 'mistakes' ? 'Mistakes & doubts' : 'Notes & shortcuts'}
            slotProps={{ htmlInput: { maxLength: 5000 } }}
            value={draft[key]}
            onChange={e => setDraft({...draft,[key]:e.target.value})}
            onBlur={commit}
          />
        ))}
      </Stack>
      <Button size="small" sx={{ mt: 1 }} onClick={commit}>
        Save notes
      </Button>
      <Typography variant="caption" color="text.secondary">
        Also saved when you leave a field.
      </Typography>
    </Card>
  );
}
