import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, Chip, Stack, TextField, Typography } from '@mui/material';
import { ArrowForwardRounded, CalendarMonthRounded } from '@mui/icons-material';
import { PieChart, Pie, Tooltip } from 'recharts';
import { api, type PlanConfig, type TimetableEntry } from '../api';
import type { Page } from './DashboardLayout';
import { duration, flex, heading, palette, panel, subjects, useStudy } from './study';
import { RevisionQueue } from './SyllabusPage';

function Ring({
  values,
  ratio,
  gauge = false,
}: {
  values: { name: string; value: number; fill: string }[];
  ratio: string;
  gauge?: boolean;
}) {
  const empty = values.every((v) => !v.value);
  return (
    <Box sx={{ width: 218, mx: 'auto', position: 'relative', my: 1 }}>
      <PieChart width={218} height={gauge ? 126 : 180}>
        <Pie
          data={empty ? [{ name: 'No time logged', value: 1, fill: '#a2aabc35' }] : values}
          dataKey="value"
          cx={104}
          cy={gauge ? 104 : 85}
          startAngle={gauge ? 180 : 90}
          endAngle={gauge ? 0 : -270}
          outerRadius={gauge ? 102 : 80}
          innerRadius={gauge ? 77 : 58}
          cornerRadius={4}
          stroke="none"
          paddingAngle={empty ? 0 : 2}
          isAnimationActive={false}
        />
        {!empty && <Tooltip formatter={(n) => `${Number(Number(n).toFixed(1))} min`} />}
      </PieChart>
      <Box
        sx={{
          position: 'absolute',
          top: gauge ? 62 : 73,
          textAlign: 'center',
          width: '100%',
          fontWeight: 750,
          fontSize: 22,
          pointerEvents: 'none',
        }}
      >
        {ratio}
      </Box>
    </Box>
  );
}

export default function DashboardPage({ go }: { go: (p: Page) => void }) {
  const { data, run, busy } = useStudy();
  const [goal, setGoal] = useState(String(data.goal));
  const [plan, setPlan] = useState<PlanConfig>();
  const [agenda, setAgenda] = useState<TimetableEntry[]>([]);
  useEffect(() => {
    void Promise.all([api.getPlanConfig(), api.getTimetable(data.today, data.today)])
      .then(([cfg, entries]) => {
        setPlan(cfg);
        setAgenda(entries.filter((e) => e.status === 'planned'));
      })
      .catch(() => setPlan(undefined));
  }, [data.today]);
  const total = data.totals.reduce((n, s) => n + s.today, 0);
  const target = data.goal * 60;
  const percent = Math.round((total / target) * 100);
  const split = subjects.map((name, i) => ({
    name,
    fill: palette[i],
    value: data.totals.find((t) => t.subject === name)?.total ?? 0,
  }));
  const all = split.reduce((n, t) => n + t.value, 0);
  const active = data.activity.find((a) => a.type === 'Active');
  const practice = active?.week ?? 0;
  const passive = data.activity.find((a) => a.type === 'Passive')?.week ?? 0;
  const week = practice + passive;
  const ready = active ? Math.round((active.ready / active.count) * 100) : 0;
  const done = data.chapters.filter((c) => c.completed || c.initial_date).length;
  const errors = data.errors.filter((e) => !e.reviewed).length;
  const daily = [...subjects, 'Mock review']
    .map((name, i) => ({
      name,
      fill: palette[i],
      value: data.totals.find((t) => t.subject === name)?.today ?? 0,
    }))
    .filter((s, i) => i < 3 || s.value);
  return (
    <Stack spacing={2}>
      {week > 0 && passive / week > 0.4 && (
        <Alert
          severity="warning"
          action={
            <Button color="inherit" onClick={() => go('focus')}>
              Practise
            </Button>
          }
        >
          Passive learning is {Number(((passive / week) * 100).toFixed(1))}% of the last 7 days. Switch
          your next block to active recall or MCQs.
        </Alert>
      )}
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: '1fr', md: 'minmax(0,2fr) minmax(255px,1fr)' },
        }}
      >
        <Card
          sx={{
            ...panel,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 2,
          }}
        >
          <Box sx={{ ...flex, justifyContent: 'space-between' }}>
            <Typography sx={heading}>Daily study goal</Typography>
            <Chip size="small" label={`${data.today} · IST`} />
          </Box>
          <Box sx={{ ...flex, justifyContent: 'space-between' }}>
            <Typography variant="h4" sx={{ fontWeight: 750, letterSpacing: '-.055em' }}>
              {duration(total)}{' '}
              <Typography component="span" color="text.secondary">
                / {data.goal}h
              </Typography>
            </Typography>
            <Typography sx={{ ...heading, color: 'success.main' }}>{percent}%</Typography>
          </Box>
          <Box
            role="progressbar"
            aria-label="Daily goal"
            aria-valuenow={Math.min(percent, 100)}
            sx={{
              height: 15,
              display: 'flex',
              bgcolor: 'action.hover',
              overflow: 'hidden',
              borderRadius: 10,
            }}
          >
            {daily.map((s) => (
              <Box
                key={s.name}
                sx={{ width: `${(s.value / Math.max(target, total)) * 100}%`, bgcolor: s.fill }}
              />
            ))}
          </Box>
          <Box sx={flex}>
            {daily.map((s) => (
              <Box key={s.name} sx={{ fontSize: 13 }}>
                <span style={{ color: s.fill }}>● </span>
                {s.name} · {duration(s.value)}
              </Box>
            ))}
          </Box>
          <Box
            component="form"
            sx={flex}
            onSubmit={(e) => {
              e.preventDefault();
              void run('/goal', { hours: Number(goal) }, 'PUT');
            }}
          >
            <TextField
              label="Target hours"
              size="small"
              type="number"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              required
              slotProps={{ htmlInput: { min: 0.25, max: 24, step: 0.25 } }}
              sx={{ width: 120 }}
            />
            <Button type="submit" disabled={busy || +goal === data.goal}>
              Save goal
            </Button>
            <Button
              sx={{ ml: 'auto' }}
              variant="contained"
              disableElevation
              endIcon={<ArrowForwardRounded />}
              onClick={() => go('focus')}
            >
              Focus timer
            </Button>
          </Box>
        </Card>
        <Card
          sx={{
            ...panel,
            background:
              'radial-gradient(circle at 105% -10%, #ffffff23 0 36%, transparent 36%),linear-gradient(125deg,#ffbe47,#f49527)',
            color: '#432705',
          }}
        >
          <Box sx={flex}>
            <CalendarMonthRounded />
            <b>NEET · {plan?.examDate ?? 'Study calendar'}</b>
          </Box>
          <Typography variant="h3" sx={{ fontWeight: 750, letterSpacing: '-.05em', my: 1.5 }}>
            {plan ? Math.max(0, (Date.parse(plan.examDate) - Date.parse(data.today)) / 86400000) : '–'}{' '}
            days
          </Typography>
          <Typography variant="body2">
            {done} of {data.chapters.length} chapters covered
          </Typography>
          <Box
            sx={{ mt: 2, p: 1.5, bgcolor: 'background.paper', color: 'text.primary', borderRadius: 3 }}
          >
            <b>{agenda[0]?.chapterTitle ?? agenda[0]?.note ?? 'Today’s schedule'}</b>
            <br />
            <Button size="small" onClick={() => go('timetable')}>
              {agenda.length} pending · View timetable
            </Button>
          </Box>
        </Card>
      </Box>
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,245px),1fr))',
        }}
      >
        <Card sx={panel}>
          <Typography sx={heading}>Subject time split</Typography>
          <Typography variant="caption" color="text.secondary">
            All time · subject minutes only
          </Typography>
          <Ring values={split} ratio={duration(all)} />
          {split.map((s) => (
            <Box key={s.name} sx={{ ...flex, mb: 0.8 }}>
              <span style={{ color: s.fill }}>●</span>
              {s.name}
              <b style={{ marginLeft: 'auto' }}>{all ? Math.round((s.value / all) * 100) : 0}%</b>
            </Box>
          ))}
        </Card>
        <Card sx={panel}>
          <Typography sx={heading}>Active vs. passive</Typography>
          <Typography variant="caption" color="text.secondary">
            Last 7 days · classified sessions
          </Typography>
          <Ring
            gauge
            ratio={week ? `${Math.round((practice / week) * 100)}% active` : 'No data'}
            values={[
              { name: 'Active', fill: palette[2], value: practice },
              { name: 'Passive', fill: palette[1], value: passive },
            ]}
          />
          <p>
            Active practice <b style={{ float: 'right' }}>{duration(practice)}</b>
          </p>
          <p>
            Passive learning <b style={{ float: 'right' }}>{duration(passive)}</b>
          </p>
          <Typography variant="body2" color="text.secondary">
            Aim for at least 60% active time. Mock tests and completed reviews count as active.
          </Typography>
        </Card>
        <Card sx={panel}>
          <Typography sx={heading}>Exam window readiness</Typography>
          <Typography variant="caption" color="text.secondary">
            2:00–5:20 PM IST · all time
          </Typography>
          <Typography
            sx={{ fontSize: 50, fontWeight: 750, letterSpacing: '-.05em', color: 'primary.main', mt: 2 }}
          >
            {active ? `${ready}%` : '—'}
          </Typography>
          <Typography variant="body2">
            {active?.ready ?? 0} of {active?.count ?? 0} active sessions and mocks started in the exam
            window.
          </Typography>
          <Stack spacing={1} sx={{ mt: 3 }}>
            <Button variant="outlined" onClick={() => go('mock')}>
              Mock tests · {data.mocks.length}
            </Button>
            <Button onClick={() => go('errors')}>{errors} errors to review</Button>
          </Stack>
        </Card>
      </Box>
      <RevisionQueue />
    </Stack>
  );
}
