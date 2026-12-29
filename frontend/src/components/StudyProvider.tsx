import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Autocomplete, Box, Button, CircularProgress, Snackbar, TextField } from '@mui/material';
import { request } from '../api';

import { StudyContext, useStudy, type Study } from './study';
export function StudyProvider({ userId, children }: { userId: number; children: ReactNode }) {
  const [data, setData] = useState<Study>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const chain = useRef(Promise.resolve(true));
  const run = useCallback((path = '', body?: object, method = 'POST') => {
    setBusy(true);
    const task = chain.current.then(async () => {
      try {
        const result = await request<Study>(
          `/study${path}`,
          path ? { method, body: JSON.stringify(body ?? {}) } : undefined,
        );
        setData(result);
        setError('');
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Unable to save');
        return false;
      }
    });
    chain.current = task;
    void task.then(() => {
      if (chain.current === task) setBusy(false);
    });
    return task;
  }, []);
  useEffect(() => {
    void Promise.resolve().then(() => run());
    const refresh = () => {
      if (!document.hidden) void run();
    };
    window.addEventListener('focus', refresh);
    const interval = setInterval(refresh, 60000);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, [run]);
  if (!data)
    return (
      <Box sx={{ p: 4 }}>
        {error ? (
          <Alert severity="error" action={<Button onClick={() => void run()}>Retry</Button>}>
            {error}
          </Alert>
        ) : (
          <CircularProgress aria-label="Loading study data" />
        )}
      </Box>
    );
  const chapter = (id: number) => data.chapters.find((c) => c.id === id)!;
  return (
    <StudyContext.Provider value={{ data, busy, run, chapter, userId }}>
      {children}
      <Snackbar open={!!error}>
        <Alert severity="error" onClose={() => setError('')}>
          {error}
        </Alert>
      </Snackbar>
    </StudyContext.Provider>
  );
}

export function ChapterPicker({
  id,
  change,
  disabled,
}: {
  id: number;
  change: (id: number) => void;
  disabled?: boolean;
}) {
  const { data, chapter } = useStudy();
  return (
    <Autocomplete
      size="small"
      disableClearable
      disabled={disabled}
      options={data.chapters}
      value={chapter(id) ?? data.chapters[0]}
      isOptionEqualToValue={(a, b) => a.id === b.id}
      onChange={(_, c) => change(c.id)}
      getOptionLabel={(c) => `${c.name} · ${c.subject} ${c.class_level}`}
      renderInput={(params) => <TextField {...params} label="Chapter" />}
    />
  );
}
