import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  ChevronLeft,
  ChevronRight,
  DoneAllOutlined,
  EventRepeatOutlined,
  HighlightOffOutlined,
} from '@mui/icons-material';
import { api } from '../api';
import type { TimetableEntry } from '../api';
import StudyPlanPage from './StudyPlanPage';

const DAY_MS = 86400000;
const SUBJECT_COLORS: Record<string, { bg: string; fg: string }> = {
  Physics: { bg: '#e3f0fd', fg: '#1565c0' },
  Chemistry: { bg: '#fff3e0', fg: '#e65100' },
  Botany: { bg: '#e8f5e9', fg: '#2e7d32' },
  Zoology: { bg: '#f3e5f5', fg: '#7b1fa2' },
};

function toISO(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
}

function mondayOf(d: Date): Date {
  const x = new Date(`${toISO(d)}T00:00:00Z`);
  const day = (x.getUTCDay() + 6) % 7;
  x.setUTCDate(x.getUTCDate() - day);
  return x;
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function TimetablePage() {
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState(7);

  const range = useMemo(() => {
    const from = weekStart;
    const to = new Date(weekStart.getTime() + 6 * DAY_MS);
    return { from: toISO(from), to: toISO(to) };
  }, [weekStart]);

  const load = useCallback(async () => {
    try {
      setEntries(await api.getTimetable(range.from, range.to));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load timetable');
    } finally {
      setLoading(false);
    }
  }, [range.from, range.to]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const byDate = useMemo(() => {
    const map = new Map<string, TimetableEntry[]>();
    for (const e of entries) {
      const list = map.get(e.date) ?? [];
      list.push(e);
      map.set(e.date, list);
    }
    return map;
  }, [entries]);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => new Date(weekStart.getTime() + i * DAY_MS)),
    [weekStart],
  );

  const generate = async () => {
    setGenerating(true);
    try {
      await api.generateTimetable(range.from, days);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to generate plan');
    } finally {
      setGenerating(false);
    }
  };

  const setStatus = async (entry: TimetableEntry, status: TimetableEntry['status']) => {
    try {
      const updated = await api.updateTimetableEntry(entry.id, { status });
      setEntries((prev) => prev.map((e) => (e.id === entry.id ? updated : e)));
    } catch {
      setError('Could not update timetable');
    }
  };

  const doneCount = entries.filter((e) => e.status === 'done').length;

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', pt: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <StudyPlanPage refresh={load} />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3, flexWrap: 'wrap' }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>
          Study Timetable
        </Typography>
        <Chip label={`${doneCount}/${entries.length} done`} color="success" variant="outlined" />
        <Box sx={{ flexGrow: 1 }} />
        <ToggleButtonGroup size="small" exclusive value={days} onChange={(_, v) => v && setDays(v)}>
          {[7, 14, 30].map((d) => (
            <ToggleButton key={d} value={d}>
              {d} days
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Button
          variant="contained"
          startIcon={<EventRepeatOutlined />}
          onClick={() => void generate()}
          disabled={generating}
        >
          {generating ? 'Generating…' : `Generate plan from ${range.from}`}
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <IconButton onClick={() => setWeekStart((w) => new Date(w.getTime() - 7 * DAY_MS))}>
          <ChevronLeft />
        </IconButton>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          {weekStart.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} —{' '}
          {new Date(weekStart.getTime() + 6 * DAY_MS).toLocaleDateString(undefined, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}
        </Typography>
        <IconButton onClick={() => setWeekStart((w) => new Date(w.getTime() + 7 * DAY_MS))}>
          <ChevronRight />
        </IconButton>
        <Button size="small" onClick={() => setWeekStart(mondayOf(new Date()))}>
          This week
        </Button>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gap: 1.5,
          gridTemplateColumns: {
            xs: '1fr',
            sm: 'repeat(2, 1fr)',
            lg: 'repeat(7, 1fr)',
          },
        }}
      >
        {weekDates.map((d, i) => {
          const iso = toISO(d);
          const dayEntries = byDate.get(iso) ?? [];
          const isToday = iso === toISO(new Date());
          return (
            <Card
              key={iso}
              sx={{
                p: 1.25,
                minHeight: 220,
                border: isToday ? 2 : 1,
                borderColor: isToday ? 'primary.main' : 'divider',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                <Typography
                  variant="subtitle2"
                  sx={{ fontWeight: 700, color: isToday ? 'primary.main' : 'text.primary' }}
                >
                  {DAY_NAMES[i]}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {d.getUTCDate()}/{d.getUTCMonth() + 1}
                </Typography>
              </Box>
              <Divider sx={{ mb: 1 }} />
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                {dayEntries.length === 0 && (
                  <Typography variant="caption" color="text.disabled">
                    No plan
                  </Typography>
                )}
                {dayEntries.map((e) => {
                  const c = SUBJECT_COLORS[e.subjectName] ?? { bg: '#eceff1', fg: '#37474f' };
                  return (
                    <Box
                      key={e.id}
                      sx={{
                        bgcolor: c.bg,
                        borderRadius: 1.5,
                        px: 1,
                        py: 0.75,
                        opacity: e.status === 'missed' ? 0.55 : 1,
                      }}
                    >
                      <Typography
                        variant="caption"
                        sx={{ fontWeight: 700, color: c.fg, display: 'block' }}
                      >
                        {e.note === 'mock:full-length' ? 'All subjects' : e.subjectName}
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{
                          fontWeight: 600,
                          textDecoration: e.status === 'done' ? 'line-through' : 'none',
                        }}
                      >
                        {e.chapterTitle ?? e.note ?? 'Revision'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {Math.floor(e.minutes / 60)}h {e.minutes % 60}m
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.25, mt: 0.5 }}>
                        <Tooltip title="Mark done">
                          <IconButton
                            size="small"
                            onClick={() => void setStatus(e, 'done')}
                            sx={{ p: 0.25 }}
                          >
                            <DoneAllOutlined
                              fontSize="small"
                              color={e.status === 'done' ? 'success' : 'action'}
                            />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Mark missed">
                          <IconButton
                            size="small"
                            onClick={() => void setStatus(e, 'missed')}
                            sx={{ p: 0.25 }}
                          >
                            <HighlightOffOutlined
                              fontSize="small"
                              color={e.status === 'missed' ? 'error' : 'action'}
                            />
                          </IconButton>
                        </Tooltip>
                        {e.status !== 'planned' && (
                          <Button
                            size="small"
                            sx={{ minWidth: 0, ml: 'auto', textTransform: 'none' }}
                            onClick={() => void setStatus(e, 'planned')}
                          >
                            reset
                          </Button>
                        )}
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            </Card>
          );
        })}
      </Box>

      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
        Plans are generated from incomplete syllabus chapters in a weighted rotation — Physics &amp;
        Chemistry 30% each, Botany &amp; Zoology 20% each. Generating again replaces only planned
        entries; done/missed history is kept.
      </Typography>
    </Box>
  );
}
