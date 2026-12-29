import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, TextField, Typography } from '@mui/material';
import { api, type StudyLog } from '../api';
import { duration, flex, heading, panel, useStudy } from './study';

// Planning controls live next to the shared weekly calendar, not a second tracker.
export default function StudyPlanPage({ refresh }: { refresh: () => Promise<void> }) {
  const { data } = useStudy();
  const [exam, setExam] = useState('');
  const [logs, setLogs] = useState<StudyLog[]>([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  useEffect(() => {
    api
      .getPlanConfig()
      .then((config) => setExam(config.examDate))
      .catch(() => setError('Unable to load exam date'));
    api
      .getStudyLogs('2000-01-01', data.today)
      .then(setLogs)
      .catch(() => setError('Unable to load shared study history'));
  }, [data.today]);
  async function apply(generate: boolean) {
    if (
      generate &&
      !confirm(
        'Replace planned entries from today to the exam on the shared timetable? Done and missed entries will be kept.',
      )
    )
      return;
    setWorking(true);
    setNotice('');
    setError('');
    try {
      await api.setPlanConfig({ examDate: exam });
      if (generate) {
        const result = await api.generatePlan();
        await refresh();
        setNotice(`${result.created} sessions planned over ${result.days} days.`);
      } else setNotice('Exam date saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update plan');
    } finally {
      setWorking(false);
    }
  }
  return (
    <Card sx={{ ...panel, mb: 2 }}>
      <Box sx={flex}>
        <Typography sx={{ ...heading, mr: 'auto' }}>Study plan to exam</Typography>
        <TextField
          size="small"
          type="date"
          label="Target exam date"
          value={exam}
          onChange={(e) => setExam(e.target.value)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <Button disabled={working || !exam} onClick={() => void apply(false)}>
          Save date
        </Button>
        <Button disabled={working || !exam || exam <= data.today} onClick={() => void apply(true)}>
          Generate full plan · {data.goal}h/day
        </Button>
      </Box>
      <Typography variant="body2" sx={{ mt: 1 }} color="text.secondary">
        This calendar is shared. Planned sessions are not logged time. Use Focus Timer to record study
        and Syllabus Tracker for reviews.
      </Typography>
      {notice && <Alert severity="success">{notice}</Alert>}
      {error && <Alert severity="error">{error}</Alert>}
      {!!logs.length && (
        <details>
          <summary>Earlier shared study logs ({logs.length})</summary>
          {logs.map((l) => (
            <p key={l.id}>
              {l.date} · {l.subjectName} · {l.chapterTitle} · {duration(l.minutes)} · {l.note}
            </p>
          ))}
        </details>
      )}
    </Card>
  );
}
