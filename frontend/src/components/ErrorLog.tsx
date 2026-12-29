import { ChapterPicker } from './StudyProvider';
import { useState } from 'react';
import { Box, Button, Card, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { flex, heading, mistakes, panel, stamp, useStudy } from './study';

export default function ErrorLog() {
  const { data, run, busy, chapter } = useStudy();
  const [id, setId] = useState(data.chapters[0].id);
  const [summary, setSummary] = useState('');
  const [type, setType] = useState('Conceptual');
  const [correction, setCorrection] = useState('');
  const [review, setReview] = useState(false);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState<number>();
  const [notice, setNotice] = useState('');
  const cards = data.errors.filter(
    (e) =>
      !e.reviewed &&
      Date.parse(e.created_at) >= Date.parse(`${data.today}T00:00:00+05:30`) - 6 * 86400000,
  );
  const item = cards[index % cards.length];
  async function mark(entry: number) {
    if (await run(`/errors/${entry}`, {}, 'PUT')) {
      setRevealed(undefined);
      setIndex(0);
    }
  }
  return (
    <Stack spacing={2}>
      <Box sx={flex}>
        <Button variant={!review ? 'contained' : 'outlined'} onClick={() => setReview(false)}>
          Error log · {data.errors.length}
        </Button>
        <Button
          variant={review ? 'contained' : 'outlined'}
          onClick={() => {
            setReview(true);
            setIndex(0);
            setRevealed(undefined);
          }}
        >
          Sunday review mode · {cards.length}
        </Button>
      </Box>
      {review ? (
        <Card
          sx={{
            ...panel,
            maxWidth: 800,
            width: '100%',
            mx: 'auto',
            textAlign: 'center',
            backgroundImage: 'linear-gradient(135deg,#8755ea12,transparent)',
          }}
        >
          <Typography variant="overline">Unreviewed · past 7 days</Typography>
          {item ? (
            <Stack spacing={2}>
              <Typography color="text.secondary">
                {(index % cards.length) + 1} / {cards.length} · {chapter(item.chapter_id).name}
              </Typography>
              <Box sx={{ py: 5, overflowWrap: 'anywhere' }}>
                <Typography variant="h5" sx={{ fontWeight: 700 }}>
                  {item.question_summary}
                </Typography>
                {revealed === item.id ? (
                  <>
                    <Chip sx={{ my: 2 }} label={mistakes[item.mistake_type]} />
                    <Typography>
                      {item.correction ||
                        'Explain the correction in your own words before marking this reviewed.'}
                    </Typography>
                  </>
                ) : (
                  <p>What went wrong? Solve it again before revealing.</p>
                )}
              </Box>
              <Box sx={{ ...flex, justifyContent: 'center' }}>
                <Button
                  disabled={cards.length < 2}
                  onClick={() => {
                    setRevealed(undefined);
                    setIndex(index + 1);
                  }}
                >
                  Skip
                </Button>
                {revealed === item.id ? (
                  <Button disabled={busy} variant="contained" onClick={() => void mark(item.id)}>
                    Mark reviewed
                  </Button>
                ) : (
                  <Button variant="contained" onClick={() => setRevealed(item.id)}>
                    Reveal correction
                  </Button>
                )}
              </Box>
            </Stack>
          ) : (
            <p>No unreviewed mistakes from the past seven days.</p>
          )}
        </Card>
      ) : (
        <Box
          sx={{
            display: 'grid',
            alignItems: 'start',
            gap: 2,
            gridTemplateColumns: { xs: '1fr', lg: 'minmax(300px,2fr) minmax(0,3fr)' },
          }}
        >
          <Card sx={panel}>
            <Stack
              component="form"
              spacing={2}
              onSubmit={async (e) => {
                e.preventDefault();
                setNotice('');
                if (await run('/errors', { chapterId: id, summary, type, correction })) {
                  setSummary('');
                  setCorrection('');
                  setNotice('Mistake saved to your review deck.');
                }
              }}
            >
              <Typography sx={heading}>Log a missed question</Typography>
              <ChapterPicker id={id} change={setId} />
              <TextField
                size="small"
                select
                label="Mistake type"
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                {Object.entries(mistakes).map(([k, label]) => (
                  <MenuItem key={k} value={k}>
                    {label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Question summary"
                required
                multiline
                minRows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                slotProps={{ htmlInput: { maxLength: 2000 } }}
              />
              <TextField
                label="Correct answer or lesson"
                multiline
                minRows={2}
                value={correction}
                onChange={(e) => setCorrection(e.target.value)}
                slotProps={{ htmlInput: { maxLength: 2000 } }}
                helperText="Hidden until you flip the flashcard."
              />
              <Button variant="contained" type="submit" disabled={busy || !summary.trim()}>
                Save mistake
              </Button>
              <Typography role="status" color="success.main">
                {notice}
              </Typography>
            </Stack>
          </Card>
          <Card sx={panel}>
            <Typography sx={heading}>Question history</Typography>
            {!data.errors.length && <p>No mistakes recorded yet.</p>}
            {data.errors.map((e) => (
              <Box
                key={e.id}
                sx={{ py: 2, borderBottom: 1, borderColor: 'divider', overflowWrap: 'anywhere' }}
              >
                <Box sx={flex}>
                  <b>{chapter(e.chapter_id).name}</b>
                  <Chip size="small" label={mistakes[e.mistake_type]} />
                </Box>
                <p>{e.question_summary}</p>
                {e.correction && (
                  <Typography variant="body2" color="text.secondary">
                    {e.correction}
                  </Typography>
                )}
                <Box sx={{ ...flex, justifyContent: 'space-between', mt: 1 }}>
                  <small>{stamp(e.created_at)} IST</small>
                  {e.reviewed ? (
                    <Chip size="small" color="success" label="Reviewed" />
                  ) : (
                    <Button disabled={busy} onClick={() => void mark(e.id)}>
                      Mark reviewed
                    </Button>
                  )}
                </Box>
              </Box>
            ))}
          </Card>
        </Box>
      )}
    </Stack>
  );
}
