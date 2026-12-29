import { useEffect, useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  ListItemButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { api, type LibraryBook } from '../api';
import { getReference, sheetId, supplements } from '../reference';

const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[’']/g, '');

export default function TopicsPage({onRevise}: {onRevise:(id:string)=>void}) {
  const [books, setBooks] = useState<LibraryBook[]>();
  const [dir, setDir] = useState('');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('notes');
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getLibraryTopics()
      .then((result) => {
        setBooks(result.books);
        setDir(result.books[0]?.dir ?? 'extra');
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load topics'));
  }, []);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!books) return <CircularProgress aria-label="Loading topics" />;

  const library = books.map((book) => ({
    ...book,
    chapters: book.chapters.map((ch) => ({
      ...ch,
      ...(getReference(book.dir, ch.chapter) ?? { topics: [] }),
    })),
  }));
  library.push({
    dir: 'extra',
    level: 'Supplement',
    subject: 'Additional chapters',
    chapters: supplements.map((ch) => ({ ...ch, sections: [] })),
  });
  const search = normalize(query.trim());
  const chapters = library.flatMap((book) =>
    book.chapters.map((ch) => ({
      ...ch,
      dir: book.dir,
      book: [book.level, book.subject, book.part].filter(Boolean).join(' · '),
    })),
  );
  const results = chapters
    .filter((ch) => search || ch.dir === dir)
    .map((ch) => {
      const full = normalize(`${ch.book} ${ch.title}`).includes(search);
      const topics = ch.topics.filter(
        (t) =>
          (mode !== 'recall' || t.recall) &&
          (full || normalize(`${t.name} ${t.summary} ${t.recall}`).includes(search)),
      );
      return { ...ch, topics, full };
    })
    .filter((ch) => ch.topics.length || (ch.full && mode === 'notes' && ch.sections.length));
  const count = results.reduce((sum, ch) => sum + ch.topics.length, 0);
  const choose = (id: string) => {
    setDir(id);
    setQuery('');
  };

  return (
    <Stack spacing={2}>
      <Box>
        <Typography variant="h5" sx={{ fontWeight: 750 }}>
          NEET quick reference
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {chapters.length - supplements.length} NCERT chapters · Original revision notes in study order.
          Topic numbers are study aids, not textbook section numbers.
        </Typography>
      </Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <TextField
          fullWidth
          size="small"
          type="search"
          label="Search all books"
          value={query}
          placeholder="Try projectile, pH or photosynthesis"
          onChange={(e) => setQuery(e.target.value)}
        />
        <TextField
          size="small"
          select
          label="View"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
          sx={{ minWidth: 210 }}
        >
          <MenuItem value="notes">Summaries + formulas</MenuItem>
          <MenuItem value="recall">Formulas + key facts</MenuItem>
        </TextField>
      </Stack>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0,1fr)', md: '230px minmax(0,1fr)' },
          gap: 2,
          alignItems: 'start',
        }}
      >
        <TextField
          select
          size="small"
          label="Book"
          value={search ? 'all' : dir}
          onChange={(e) => choose(e.target.value)}
          sx={{ display: { md: 'none' } }}
        >
          {search && <MenuItem value="all">All books</MenuItem>}
          {library.map((b) => (
            <MenuItem key={b.dir} value={b.dir}>
              {b.level} · {b.subject} {b.part}
            </MenuItem>
          ))}
        </TextField>
        <Card
          variant="outlined"
          sx={{
            p: 1,
            display: { xs: 'none', md: 'block' },
            position: 'sticky',
            top: 12,
            maxHeight: '95dvh',
            overflow: 'auto',
          }}
        >
          {library.map((b, i) => (
            <Box key={b.dir}>
              {b.level !== library[i - 1]?.level && (
                <Typography variant="overline" sx={{ px: 1.5, color: 'text.secondary' }}>
                  {b.level}
                </Typography>
              )}
              <ListItemButton
                selected={!search && b.dir === dir}
                onClick={() => choose(b.dir)}
                sx={{ borderRadius: 2, justifyContent: 'space-between' }}
              >
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {b.subject}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {b.part}
                </Typography>
              </ListItemButton>
            </Box>
          ))}
        </Card>
        <Box>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
            <Typography sx={{ fontWeight: 700 }}>{search ? 'All books' : results[0]?.book}</Typography>
            <Chip size="small" label={`${count} ${mode === 'notes' ? 'topics' : 'recall items'}`} />
            {search && (
              <Button size="small" onClick={() => setQuery('')}>
                Clear search
              </Button>
            )}
          </Stack>
          {!results.length && (
            <Alert severity="info">No matches. Try a shorter term or switch to summaries.</Alert>
          )}
          {results.map((ch, i) => (
            <Accordion
              key={`${ch.dir}-${ch.chapter}-${mode}-${search}`}
              disableGutters
              variant="outlined"
              defaultExpanded={i === 0 || (!!search && results.length <= 5)}
              slotProps={{ transition: { unmountOnExit: true } }}
              sx={{ mb: 1, borderRadius: '12px !important', '&:before': { display: 'none' } }}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Box>
                  {search && (
                    <Typography variant="caption" color="text.secondary">
                      {ch.book}
                    </Typography>
                  )}
                  <Typography sx={{ fontWeight: 700 }}>
                    {ch.chapter}. {ch.title}
                  </Typography>
                </Box>
              </AccordionSummary>
              <AccordionDetails>
                {ch.dir === 'extra' && (
                  <Typography color="text.secondary" variant="body2">
                    Tracker supplement, not a separate chapter in the current PDF library. Check the
                    official syllabus for your exam year.
                  </Typography>
                )}
                {ch.topics.map((t) => (
                  <Box
                    key={t.number}
                    sx={{ py: 1.75, borderTop: 1, borderColor: 'divider', overflowWrap: 'anywhere' }}
                  >
                    <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 750 }}>
                      {ch.chapter}.{t.number} · {t.name}
                      <Button size="small" sx={{ml:1}} onClick={() => onRevise(sheetId(ch.dir,ch.chapter,t.number))}>Revise</Button>
                    </Typography>
                    {mode === 'notes' && (
                      <Typography variant="body2" sx={{ mt: 0.5, lineHeight: 1.65 }}>
                        {t.summary}
                      </Typography>
                    )}
                    {t.recall && (
                      <Box
                        sx={{
                          mt: 1,
                          p: 1.25,
                          bgcolor: 'action.hover',
                          borderLeft: '3px solid #9463ed',
                          borderRadius: 1,
                          fontSize: 15,
                          lineHeight: 1.65,
                          fontWeight: 600,
                        }}
                      >
                        {t.recall}
                      </Box>
                    )}
                  </Box>
                ))}
                {mode === 'notes' && ch.sections.length > 0 && (
                  <details>
                    <summary style={{ cursor: 'pointer' }}>
                      Original PDF outline ({ch.sections.length} extracted headings)
                    </summary>
                    {ch.sections.map((s, j) => (
                      <Typography variant="body2" key={j} sx={{ mt: 1 }}>
                        {s.number} {s.title}
                      </Typography>
                    ))}
                  </details>
                )}
              </AccordionDetails>
            </Accordion>
          ))}
        </Box>
      </Box>
    </Stack>
  );
}
