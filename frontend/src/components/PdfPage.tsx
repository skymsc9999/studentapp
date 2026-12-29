import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  List,
  ListItemButton,
  ListItemText,
  Typography,
} from '@mui/material';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import { api } from '../api';
import type { PdfFileEntry } from '../api';

interface PdfGroup {
  key: string;
  label: string;
  files: PdfFileEntry[];
}

export default function PdfPage() {
  const [files, setFiles] = useState<PdfFileEntry[]>([]);
  const [selected, setSelected] = useState<PdfFileEntry | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    api
      .getPdfFiles()
      .then((list) => {
        setFiles(list);
        if (list.length) setSelected(list[0]);
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : 'Failed to load PDF list'),
      )
      .finally(() => setLoadingList(false));
  }, []);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setLoadingPdf(true);
    setError(null);
    api
      .getPdfObjectUrl(selected.file)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = url;
        setObjectUrl(url);
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : 'Failed to load PDF'),
      )
      .finally(() => {
        if (!cancelled) setLoadingPdf(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected]);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const groups = useMemo<PdfGroup[]>(() => {
    const map = new Map<string, PdfGroup>();
    for (const f of files) {
      const key = `${f.level}|${f.subject}|${f.part ?? ''}`;
      const label = [f.level, f.subject, f.part].filter(Boolean).join(' · ');
      const g = map.get(key) ?? { key, label, files: [] };
      g.files.push(f);
      map.set(key, g);
    }
    return [...map.values()];
  }, [files]);

  if (loadingList) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  const selectedLabel = selected
    ? [selected.level, selected.subject, selected.part]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <Box sx={{ display: 'flex', gap: 2, height: 'calc(100vh - 140px)' }}>
      <Card
        variant="outlined"
        sx={{ width: 300, flexShrink: 0, overflow: 'auto' }}
      >
        <CardContent sx={{ p: 1, '&:last-child': { pb: 1 } }}>
          <Typography variant="subtitle2" sx={{ px: 1, py: 1 }}>
            NCERT Library · {files.length} chapters
          </Typography>
          <List dense disablePadding>
            {groups.map((g) => (
              <Box key={g.key}>
                <Typography
                  variant="overline"
                  sx={{
                    display: 'block',
                    px: 1,
                    pt: 1.5,
                    pb: 0.5,
                    color: 'primary.main',
                    fontWeight: 700,
                    letterSpacing: 0.4,
                  }}
                >
                  {g.label}
                </Typography>
                {g.files.map((f) => (
                  <ListItemButton
                    key={f.file}
                    selected={selected?.file === f.file}
                    onClick={() => setSelected(f)}
                    sx={{ pl: 2 }}
                  >
                    <ListItemText
                      primary={
                        <Box
                          component="span"
                          sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
                        >
                          <PictureAsPdfIcon fontSize="small" color="error" />
                          <span>
                            {f.chapter}. {f.title}
                          </span>
                        </Box>
                      }
                    />
                  </ListItemButton>
                ))}
              </Box>
            ))}
          </List>
        </CardContent>
      </Card>

      <Card
        variant="outlined"
        sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}
      >
        <CardContent
          sx={{
            p: 0,
            flexGrow: 1,
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            '&:last-child': { pb: 0 },
          }}
        >
          {selected && (
            <Box
              sx={{
                px: 2,
                py: 1,
                borderBottom: 1,
                borderColor: 'divider',
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                flexWrap: 'wrap',
              }}
            >
              <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                Ch. {selected.chapter}: {selected.title}
              </Typography>
              <Chip label={selectedLabel} size="small" variant="outlined" />
              <Chip label={selected.file} size="small" variant="outlined" />
            </Box>
          )}
          {error && (
            <Alert severity="error" sx={{ m: 2 }}>
              {error}
            </Alert>
          )}
          <Box sx={{ flexGrow: 1, minHeight: 0, position: 'relative' }}>
            {loadingPdf && (
              <Box
                sx={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  bgcolor: 'background.paper',
                  zIndex: 1,
                }}
              >
                <CircularProgress />
              </Box>
            )}
            {objectUrl && (
              <iframe
                key={objectUrl}
                src={objectUrl}
                title="NCERT PDF"
                style={{ width: '100%', height: '100%', border: 0 }}
              />
            )}
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
