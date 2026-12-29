import { ChapterPicker } from './StudyProvider';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Checkbox,
  Chip,
  FormControlLabel,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { Page } from './DashboardLayout';
import { clock, flex, grid, heading, panel, stamp, useStudy } from './study';

const MockReport = lazy(() => import('./MockReport'));
const presets = [
  ['50/10 Pomodoro', 50, 10],
  ['90/15 Deep work', 90, 15],
  ['Custom timer', 25, 5],
] as const;
const rounds = ['Biology', 'Chemistry', 'Physics', 'Final review'];
const targets = [45, 50, 85, 20];
type Timer = {
  kind: 'focus' | 'break' | 'mock';
  start: number;
  end: number;
  paused: number;
  minutes: number;
  rest: number;
  chapterId: number;
  activity: string;
  complete: boolean;
  laps: number[];
  finished?: number;
  logged?: boolean;
};
type Props = { page: Page; go: (p: Page) => void };

export function Timers({ page, go }: Props) {
  const { data, userId, run, chapter, busy } = useStudy();
  const key = `neet-clock-${userId}`;
  const [timer, setTimer] = useState<Timer | null>(() =>
    JSON.parse(localStorage.getItem(key) ?? 'null'),
  );
  const [now, setNow] = useState(Date.now);
  const [mode, setMode] = useState(0);
  const [minutes, setMinutes] = useState('50');
  const [rest, setRest] = useState('10');
  const [chapterId, setChapter] = useState(
    data.chapters.find((c) => c.weightage === 'High')?.id ?? data.chapters[0].id,
  );
  const [activity, setActivity] = useState('Active');
  const [complete, setComplete] = useState(false);
  const [questions, setQuestions] = useState('180');
  const [failed, setFailed] = useState(false);
  const saving = useRef(false);
  const [message, setMessage] = useState('');
  const focus = page === 'focus';
  const mock = page === 'mock';
  const owner = timer?.kind === 'mock' ? 'mock' : 'focus';
  const seconds = timer ? Math.max(0, Math.ceil((timer.end - (timer.paused || now)) / 1000)) : 0;
  const elapsed = timer ? (timer.finished ?? Math.max(0, timer.minutes * 60 - seconds)) : 0;
  const expired = !!timer && (seconds === 0 || timer.finished !== undefined);
  const round = timer?.laps.length ?? 0;
  const lap = elapsed - (timer?.laps.reduce((a, b) => a + b, 0) ?? 0);

  function store(value: Timer | null) {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
    setTimer(value);
    setNow(Date.now());
    setFailed(false);
  }
  useEffect(() => {
    if (!timer || timer.paused || expired) return;
    const id = setInterval(() => setNow(Date.now()), 300);
    return () => clearInterval(id);
  }, [timer, expired]);

  // Keep the clock mounted across pages. The server deduplicates by start time on reload.
  useEffect(() => {
    if (!timer || timer.kind !== 'focus' || !expired || timer.logged || saving.current || failed) return;
    saving.current = true;
    void run('/sessions', {
      chapterId: timer.chapterId,
      activity: timer.activity,
      minutes: timer.minutes,
      start: new Date(timer.start).toISOString(),
      complete: timer.complete,
    }).then((ok) => {
      saving.current = false;
      if (ok) {
        const logged = { ...timer, logged: true };
        localStorage.setItem(key, JSON.stringify(logged));
        setTimer(logged);
      } else setFailed(true);
    });
  }, [timer, expired, failed, key, run]);

  function start(kind: Timer['kind']) {
    const start = Date.now();
    const length = kind === 'mock' ? 200 : kind === 'break' ? timer!.rest : Number(minutes);
    setMessage('');
    store({
      kind,
      start,
      end: start + length * 60000,
      paused: 0,
      minutes: length,
      rest: Number(rest),
      chapterId,
      activity,
      complete,
      laps: [],
    });
  }
  function switchRound(end = false) {
    if (!timer) return;
    const total = Math.min(12000, Math.floor((Date.now() - timer.start) / 1000));
    const used = timer.laps.reduce((a, b) => a + b, 0);
    if (total <= used) return;
    if (end) store({ ...timer, finished: total });
    else store({ ...timer, laps: [...timer.laps, total - used] });
  }
  async function saveMock() {
    if (!timer) return;
    const laps = [...timer.laps, lap];
    while (laps.length < 4) laps.push(0);
    if (
      await run('/mocks', {
        laps,
        start: new Date(timer.start).toISOString(),
        questions: Number(questions),
      })
    ) {
      store(null);
      setMessage('Mock saved. Compare your rounds below.');
    }
  }
  const notice = timer && page !== owner && (
    <Alert
      sx={{ mb: 2 }}
      severity={expired ? 'success' : 'info'}
      action={<Button onClick={() => go(owner)}>Open</Button>}
    >
      {timer.kind === 'mock' ? 'Mock test' : timer.kind === 'focus' ? 'Focus session' : 'Break'} ·{' '}
      {expired ? 'Finished' : clock(seconds)} {timer.paused ? '· Paused' : ''}
    </Alert>
  );
  if (!focus && !mock) return notice;
  const valid =
    Number.isInteger(+minutes) &&
    +minutes >= 1 &&
    +minutes <= 720 &&
    Number.isInteger(+rest) &&
    +rest >= 0 &&
    +rest <= 120;
  return (
    <Stack spacing={2}>
      {notice}
      {message && (
        <Alert severity="success" onClose={() => setMessage('')}>
          {message}
        </Alert>
      )}
      <Box sx={grid}>
        <Card sx={panel}>
          {focus ? (
            <Stack spacing={2.2}>
              <Typography sx={heading}>Set up a focus session</Typography>
              <ChapterPicker
                id={timer?.kind === 'focus' ? timer.chapterId : chapterId}
                change={setChapter}
                disabled={!!timer}
              />
              <TextField
                select
                label="Activity type"
                size="small"
                value={timer?.kind === 'focus' ? timer.activity : activity}
                onChange={(e) => setActivity(e.target.value)}
                disabled={!!timer}
              >
                <MenuItem value="Active">Active · MCQs / revision</MenuItem>
                <MenuItem value="Passive">Passive · lectures / reading</MenuItem>
              </TextField>
              {!timer && (
                <TextField
                  select
                  size="small"
                  label="Mode"
                  value={mode}
                  onChange={(e) => {
                    const n = +e.target.value;
                    setMode(n);
                    setMinutes(String(presets[n][1]));
                    setRest(String(presets[n][2]));
                  }}
                >
                  {presets.map(([name], i) => (
                    <MenuItem key={name} value={i}>
                      {name}
                    </MenuItem>
                  ))}
                </TextField>
              )}
              {mode === 2 && !timer && (
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <TextField
                    type="number"
                    label="Focus (min)"
                    value={minutes}
                    onChange={(e) => setMinutes(e.target.value)}
                    slotProps={{ htmlInput: { min: 1, max: 720 } }}
                  />
                  <TextField
                    type="number"
                    label="Break (min)"
                    value={rest}
                    onChange={(e) => setRest(e.target.value)}
                    slotProps={{ htmlInput: { min: 0, max: 120 } }}
                  />
                </Box>
              )}
              {!timer && (
                <FormControlLabel
                  control={
                    <Checkbox checked={complete} onChange={(e) => setComplete(e.target.checked)} />
                  }
                  label="Mark initial chapter study complete when the timer ends"
                />
              )}
              <Typography variant="body2" color="text.secondary">
                Only completed focus minutes count. Breaks are excluded. Sessions starting from 2:00 PM
                through 5:20 PM IST are tagged automatically.
              </Typography>
            </Stack>
          ) : (
            <Stack spacing={2}>
              <Typography sx={heading}>200-minute exam simulator</Typography>
              {rounds.map((name, i) => (
                <Box
                  key={name}
                  sx={{
                    ...flex,
                    p: 1.3,
                    borderRadius: 2,
                    bgcolor: i === round && timer?.kind === 'mock' ? 'action.selected' : 'action.hover',
                  }}
                >
                  <b>
                    {i + 1}. {name}
                  </b>
                  <span style={{ marginLeft: 'auto' }}>{targets[i]} min</span>
                  {timer?.kind === 'mock' && i <= round && (
                    <Chip size="small" label={clock(timer.laps[i] ?? lap)} />
                  )}
                </Box>
              ))}
              <Typography variant="body2" color="text.secondary">
                The three subject targets total 180 minutes. Use the last 20 for checking answers. Switch
                rounds manually; the exam clock never pauses.
              </Typography>
            </Stack>
          )}
        </Card>
        <Card
          sx={{
            ...panel,
            display: 'grid',
            placeContent: 'center',
            textAlign: 'center',
            minHeight: 315,
            backgroundImage: 'radial-gradient(ellipse at top right,#8054fc20,transparent 75%)',
          }}
        >
          {timer && owner !== page ? (
            <Button onClick={() => go(owner)}>Finish your {timer.kind} first</Button>
          ) : (
            <>
              <Typography sx={heading}>
                {mock
                  ? expired
                    ? 'Mock finished'
                    : timer
                      ? rounds[round]
                      : 'Ready for your mock?'
                  : timer?.kind === 'break'
                    ? 'Break'
                    : expired
                      ? 'Session finished'
                      : timer?.paused
                        ? 'Paused'
                        : 'Focus time'}
              </Typography>
              <Typography
                sx={{
                  fontVariantNumeric: 'tabular-nums',
                  fontWeight: 750,
                  fontSize: 'clamp(45px,6vw,83px)',
                  letterSpacing: '-.055em',
                }}
              >
                {clock(timer ? seconds : mock ? 12000 : valid ? Number(minutes) * 60 : 0)}
              </Typography>
              <LinearProgress
                variant="determinate"
                value={timer ? (elapsed / (timer.minutes * 60)) * 100 : 0}
                sx={{ height: 8, borderRadius: 6, mb: 2 }}
              />
              {!timer ? (
                <Button
                  variant="contained"
                  disabled={focus && !valid}
                  onClick={() => start(mock ? 'mock' : 'focus')}
                >
                  {mock ? 'Start mock test' : 'Start focus'}
                </Button>
              ) : !expired ? (
                <Stack spacing={1}>
                  {mock ? (
                    <>
                      <Typography color={lap > targets[round] * 60 ? 'error' : 'text.secondary'}>
                        Lap {clock(lap)} / {targets[round]} min
                      </Typography>
                      {round < 3 && (
                        <Button variant="contained" disabled={lap < 1} onClick={() => switchRound()}>
                          Lap · Switch to {rounds[round + 1]}
                        </Button>
                      )}
                      <Button variant="outlined" disabled={lap < 1} onClick={() => switchRound(true)}>
                        Finish exam
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="contained"
                      onClick={() => {
                        const now = Date.now();
                        store(
                          timer.paused
                            ? { ...timer, paused: 0, end: timer.end + now - timer.paused }
                            : { ...timer, paused: now },
                        );
                      }}
                    >
                      {timer.paused ? 'Resume' : 'Pause'}
                    </Button>
                  )}
                  <Button
                    color="inherit"
                    onClick={() => {
                      if (
                        timer.kind === 'break' ||
                        confirm('Discard this unfinished timer without logging it?')
                      )
                        store(null);
                    }}
                  >
                    {timer.kind === 'break' ? 'Skip break' : 'Discard timer'}
                  </Button>
                </Stack>
              ) : mock ? (
                <Stack spacing={2}>
                  <TextField
                    size="small"
                    label="Questions attempted"
                    value={questions}
                    type="number"
                    onChange={(e) => setQuestions(e.target.value)}
                    slotProps={{ htmlInput: { min: 0, max: 200 } }}
                  />
                  <Button
                    variant="contained"
                    disabled={
                      busy ||
                      !questions ||
                      !Number.isInteger(+questions) ||
                      +questions < 0 ||
                      +questions > 200
                    }
                    onClick={() => void saveMock()}
                  >
                    Save & analyse
                  </Button>
                </Stack>
              ) : timer.kind === 'break' ? (
                <Button onClick={() => store(null)}>Back to focus</Button>
              ) : !timer.logged ? (
                failed ? (
                  <Button onClick={() => setFailed(false)}>Retry saving session</Button>
                ) : (
                  'Saving session…'
                )
              ) : (
                <Stack spacing={1}>
                  <Typography color="success.main">
                    {timer.minutes} minutes saved · {chapter(timer.chapterId).name}
                  </Typography>
                  <FormControlLabel
                    control={
                      <Checkbox
                        disabled={busy || !!chapter(timer.chapterId).initial_date}
                        checked={!!chapter(timer.chapterId).initial_date}
                        onChange={() =>
                          void run(`/chapters/${timer.chapterId}`, { complete: true }, 'PATCH')
                        }
                      />
                    }
                    label="Mark initial chapter study complete"
                  />
                  {chapter(timer.chapterId).initial_date && (
                    <Button onClick={() => go('syllabus')}>View review schedule</Button>
                  )}
                  {!!timer.rest && (
                    <Button
                      variant="contained"
                      onClick={() => {
                        start('break');
                        setComplete(false);
                      }}
                    >
                      Start {timer.rest} min break
                    </Button>
                  )}
                  <Button
                    onClick={() => {
                      store(null);
                      setComplete(false);
                    }}
                  >
                    New session
                  </Button>
                </Stack>
              )}
            </>
          )}
        </Card>
      </Box>
      {focus ? (
        <Card sx={panel}>
          <Typography sx={heading}>Recent sessions</Typography>
          {!data.recent.length && <p>Completed focus and revision sessions will appear here.</p>}
          {data.recent.map((s) => (
            <Box key={s.id} sx={{ ...flex, py: 1.4, borderBottom: 1, borderColor: 'divider' }}>
              <b>{chapter(s.chapter_id).name}</b>
              <span>
                {s.activity_type} · {s.duration_minutes} min
              </span>
              {!!s.is_exam_window && <Chip size="small" color="success" label="Exam window" />}
              <span style={{ marginLeft: 'auto' }}>{stamp(s.start_time)} IST</span>
            </Box>
          ))}
        </Card>
      ) : (
        <Suspense fallback="Loading comparison…">
          <MockReport />
        </Suspense>
      )}
    </Stack>
  );
}
