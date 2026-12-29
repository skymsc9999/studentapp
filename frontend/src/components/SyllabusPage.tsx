import { useState } from 'react';
import { Box, Button, Card, Chip, MenuItem, Rating, Stack, TextField, Typography } from '@mui/material';
import { api } from '../api';
import { duration, flex, heading, palette, panel, subjects, useStudy, type Chapter } from './study';

export function RevisionQueue() {
  const { data, chapter, run, busy } = useStudy();
  const [filter, setFilter] = useState('Due');
  const due = data.queue.filter((q) => q.status !== 'Completed' && q.due_date <= data.today);
  const list =
    filter === 'Due'
      ? due
      : data.queue.filter((q) =>
          filter === 'Upcoming'
            ? q.status === 'Pending' && q.due_date > data.today
            : q.status === 'Completed',
        );
  return (
    <Card sx={panel}>
      <Box sx={{ ...flex, justifyContent: 'space-between' }}>
        <Typography sx={heading}>Today’s revisions · {due.length}</Typography>
        <Box sx={flex}>
          {['Due', 'Upcoming', 'Completed'].map((f) => (
            <Chip
              clickable
              key={f}
              size="small"
              color={filter === f ? 'primary' : 'default'}
              label={f}
              onClick={() => setFilter(f)}
            />
          ))}
        </Box>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ my: 1 }}>
        Days 1, 3, 7 and 21 after initial study. Completing a review logs 30 minutes of active study.
      </Typography>
      {!list.length && (
        <Typography variant="body2" sx={{ mt: 2 }}>
          {filter === 'Due'
            ? 'Nothing due today. Mark a chapter studied to schedule reviews.'
            : `No ${filter.toLowerCase()} reviews yet.`}
        </Typography>
      )}
      <Box sx={{ maxHeight: 300, overflow: 'auto' }}>
        {list.map((q) => (
          <Box key={q.id} sx={{ ...flex, py: 1, borderTop: 1, borderColor: 'divider' }}>
            <Chip
              label={q.status === 'Pending' && q.due_date === data.today ? 'Today' : q.status}
              color={q.status === 'Overdue' ? 'error' : q.status === 'Completed' ? 'success' : 'default'}
              size="small"
            />
            <b>{chapter(q.chapter_id).name}</b>
            <Typography
              variant="body2"
              sx={{ color: q.status === 'Overdue' ? 'error.main' : 'text.secondary' }}
            >
              {q.due_date} · Day {q.interval_day}
            </Typography>
            {filter === 'Due' && (
              <Button
                sx={{ ml: 'auto' }}
                disabled={busy}
                onClick={() => void run(`/reviews/${q.id}`, {}, 'PUT')}
              >
                Complete +30m
              </Button>
            )}
          </Box>
        ))}
      </Box>
    </Card>
  );
}

function ChapterRow({ c }: { c: Chapter }) {
  const { data, run, busy } = useStudy();
  const history = data.history.filter((h) => h.canonical_id === c.id);
  const [error, setError] = useState('');
  return (
    <Box sx={{ borderTop: 1, borderColor: 'divider', py: 1.5 }}>
      <Box
        sx={{
          display: 'grid',
          alignItems: 'center',
          gap: 1.5,
          gridTemplateColumns: { xs: '1fr 1fr', lg: 'minmax(220px,1fr) 145px 100px 95px 155px' },
        }}
      >
        <Box sx={{ gridColumn: { xs: '1/-1', lg: 'auto' } }}>
          <Typography sx={{ fontWeight: 650, fontSize: 15 }}>{c.name}</Typography>
          <Typography variant="caption" color="text.secondary">
            Class {c.class_level} · {c.weightage} weightage {c.completed ? '· Previously completed' : ''}
          </Typography>
        </Box>
        <Box>
          <Typography sx={{ display: 'block' }} variant="caption">
            Confidence · {c.confidence_rating}/5
          </Typography>
          <Rating
            size="small"
            name={`rating-${c.id}`}
            value={c.confidence_rating}
            disabled={busy}
            onChange={(_, value) => {
              if (value) void run(`/chapters/${c.id}`, { confidence: value }, 'PATCH');
            }}
          />
        </Box>
        <Button
          size="small"
          variant="outlined"
          disabled={busy}
          aria-label={`Add PYQ for ${c.name}`}
          onClick={() => void run(`/chapters/${c.id}`, { increment: true }, 'PATCH')}
        >
          {c.pyqs_solved} PYQs +
        </Button>
        <b>{duration(c.total_minutes_logged)}</b>
        {c.initial_date ? (
          <Chip size="small" color="success" label={`Studied ${c.initial_date}`} />
        ) : (
          <Button
            size="small"
            disabled={busy}
            onClick={() => void run(`/chapters/${c.id}`, { complete: true }, 'PATCH')}
          >
            {c.completed ? 'Start reviews' : 'Mark studied'}
          </Button>
        )}
      </Box>
      <details style={{ marginTop: 5 }}>
        <summary style={{ cursor: 'pointer', color: 'var(--muted)', fontSize: 12 }}>
          Chapter notes {history.some((h) => h.notes) ? '· Saved' : ''}
        </summary>
        {(history.length
          ? history
          : [{ id: c.id, section: c.subject, notes: '', status: 'pending', revision_count: 0 }]
        ).map((h) => (
          <TextField
            key={h.id}
            sx={{ mt: 1.5 }}
            fullWidth
            multiline
            size="small"
            defaultValue={h.notes ?? ''}
            label={`${h.section} · Shared notes · ${h.status} · ${h.revision_count} earlier revisions`}
            onBlur={async (e) => {
              try {
                await api.setChapterState(h.id, { notes: e.target.value });
                await run();
                setError('');
              } catch {
                setError('Could not save notes');
              }
            }}
          />
        ))}
        {error}
      </details>
    </Box>
  );
}

export default function SyllabusPage() {
  const { data } = useStudy();
  const [level, setLevel] = useState('All');
  const [weight, setWeight] = useState('All');
  const [search, setSearch] = useState('');
  const chapters = data.chapters.filter(
    (c) =>
      (level === 'All' || String(c.class_level) === level) &&
      (weight === 'All' || c.weightage === weight) &&
      `${c.subject} ${c.name}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <Stack spacing={2}>
      <RevisionQueue />
      <Card sx={{ ...panel, ...flex }}>
        <TextField
          size="small"
          label="Search chapters"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ flex: '1 1 200px' }}
        />
        <TextField
          size="small"
          label="Class"
          select
          value={level}
          sx={{ minWidth: 95 }}
          onChange={(e) => setLevel(e.target.value)}
        >
          {['All', '11', '12'].map((v) => (
            <MenuItem key={v} value={v}>
              {v}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          size="small"
          label="Weightage"
          select
          value={weight}
          sx={{ minWidth: 130 }}
          onChange={(e) => setWeight(e.target.value)}
        >
          {['All', 'High', 'Medium', 'Low'].map((v) => (
            <MenuItem key={v} value={v}>
              {v}
            </MenuItem>
          ))}
        </TextField>
        <Chip label={`${chapters.length} chapters`} />
        <Typography variant="caption" color="text.secondary" sx={{ width: '100%' }}>
          Weightage is a sample priority guide, not an official exam distribution. Mark studied once to
          create four review dates.
        </Typography>
      </Card>
      {subjects.map((s, i) => {
        const rows = chapters.filter((c) => c.subject === s);
        return (
          rows.length > 0 && (
            <Card sx={panel} key={s}>
              <Typography sx={{ ...heading, mb: 2 }}>
                <span style={{ color: palette[i] }}>●</span> {s} ·{' '}
                {rows.filter((c) => c.initial_date || c.completed).length}/{rows.length}
              </Typography>
              {rows.map((c) => (
                <ChapterRow c={c} key={c.id} />
              ))}
            </Card>
          )
        );
      })}
    </Stack>
  );
}
