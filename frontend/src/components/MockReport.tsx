import { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Legend,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { Box, Card, Chip, MenuItem, TextField, Typography } from '@mui/material';
import { clock, flex, heading, panel, stamp, useStudy } from './study';

export default function MockReport() {
  const {
    data: { mocks },
  } = useStudy();
  const [id, setId] = useState(0);
  const mock = mocks.find((m) => m.id === id) ?? mocks[0];
  if (!mock)
    return (
      <Card sx={panel}>
        Finish a mock and enter your attempted question count to compare your laps with the targets.
      </Card>
    );
  const raw = [mock.biology_seconds, mock.chemistry_seconds, mock.physics_seconds];
  const total = raw.reduce((n, v) => n + v, mock.review_seconds);
  const rows = ['Biology', 'Chemistry', 'Physics'].map((name, i) => ({
    name,
    Actual: raw[i] / 60,
    Ideal: [45, 50, 85][i],
  }));
  return (
    <Card sx={panel}>
      <Box sx={{ ...flex, justifyContent: 'space-between' }}>
        <Typography sx={heading}>Actual vs. ideal · minutes</Typography>
        <TextField
          size="small"
          select
          label="Mock history"
          value={id}
          onChange={(e) => setId(+e.target.value)}
        >
          <MenuItem value={0}>Latest test</MenuItem>
          {mocks.map((m) => (
            <MenuItem key={m.id} value={m.id}>
              #{m.id} · {stamp(m.start_time)}
            </MenuItem>
          ))}
        </TextField>
      </Box>
      <Box sx={{ ...flex, my: 2 }}>
        <Chip label={`${clock(total)} total`} />
        <Chip label={`${mock.questions} attempted`} />
        <Chip
          label={
            mock.questions
              ? `${(total / mock.questions).toFixed(1)} sec / question`
              : 'No questions attempted'
          }
        />
        <Chip label={`Final review ${clock(mock.review_seconds)} / 20:00`} />
        {!!mock.is_exam_window && <Chip color="success" label="Exam window" />}
      </Box>
      <ResponsiveContainer width="100%" height={230}>
        <BarChart data={rows} margin={{ left: -25, right: 5 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="#8995ab40" />
          <XAxis dataKey="name" fontSize={12} />
          <YAxis fontSize={12} />
          <Tooltip formatter={(v) => clock(Math.round(Number(v) * 60))} />
          <Legend />
          <Bar dataKey="Ideal" fill="#edac34" radius={[5, 5, 0, 0]} maxBarSize={52} />
          <Bar dataKey="Actual" fill="#8755ea" radius={[5, 5, 0, 0]} maxBarSize={52} />
        </BarChart>
      </ResponsiveContainer>
      <Box sx={{ ...flex, justifyContent: 'space-around', mt: 1 }}>
        {rows.map((r) => (
          <span key={r.name}>
            {r.name} <b>{clock(Math.round(r.Actual * 60))}</b> / {r.Ideal}:00
          </span>
        ))}
      </Box>
    </Card>
  );
}
