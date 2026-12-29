import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  CircularProgress,
  Divider,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Link,
  TextField,
  Typography,
} from '@mui/material';
import {
  AdminPanelSettingsOutlined,
  AutoStoriesOutlined,
  TimerOutlined,
  LockOutlined,
  MailOutlined,
  PictureAsPdfOutlined,
  SchoolOutlined,
  Visibility,
  VisibilityOff,
} from '@mui/icons-material';
import { api, setToken } from '../api';
import type { User } from '../api';

interface Props {
  onLogin: (user: User) => void;
}

const FEATURES = [
  {
    icon: <TimerOutlined />,
    title: 'Focus Timer',
    text: 'Track active practice and passive study by chapter.',
  },
  {
    icon: <AutoStoriesOutlined />,
    title: 'Smart Revision',
    text: 'Review due chapters and revisit missed questions.',
  },
  {
    icon: <PictureAsPdfOutlined />,
    title: 'Official PDFs',
    text: 'Read Physics, Chemistry and Biology for Classes XI and XII.',
  },
];

export default function SignIn({ onLogin }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.login(email, password);
      setToken(res.accessToken);
      if (remember) {
        localStorage.setItem('user', JSON.stringify(res.user));
      }
      onLogin(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        bgcolor: 'background.default',
      }}
    >
      {/* Brand panel */}
      <Box
        sx={{
          display: { xs: 'none', md: 'flex' },
          flex: '0 0 44%',
          flexDirection: 'column',
          justifyContent: 'space-between',
          p: 6,
          background: 'linear-gradient(160deg, #1a237e 0%, #283593 55%, #3949ab 100%)',
          color: 'common.white',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <SchoolOutlined sx={{ fontSize: 36 }} />
          <Typography variant="h6" sx={{ fontWeight: 700, letterSpacing: 0.5 }}>
            STUDENTAPP
          </Typography>
        </Box>

        <Box>
          <Typography variant="h3" sx={{ fontWeight: 800, mb: 2, lineHeight: 1.15 }}>
            Prepare for NEET,
            <br />
            the NCERT way.
          </Typography>
          <Typography variant="body1" sx={{ opacity: 0.85, maxWidth: 380, mb: 5 }}>
            Plan your syllabus, time each mock round and learn from your mistakes.
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {FEATURES.map((f) => (
              <Box key={f.title} sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
                <Box
                  sx={{
                    width: 40,
                    height: 40,
                    borderRadius: 2,
                    bgcolor: 'rgba(255,255,255,0.12)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {f.icon}
                </Box>
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                    {f.title}
                  </Typography>
                  <Typography variant="body2" sx={{ opacity: 0.75 }}>
                    {f.text}
                  </Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>

        <Typography variant="caption" sx={{ opacity: 0.6 }}>
          © {new Date().getFullYear()} StudentApp · NEET preparation
        </Typography>
      </Box>

      {/* Form panel */}
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          p: { xs: 3, sm: 6 },
        }}
      >
        <Box sx={{ width: '100%', maxWidth: 420 }}>
          <Box sx={{ display: { xs: 'flex', md: 'none' }, alignItems: 'center', gap: 1.5, mb: 4 }}>
            <SchoolOutlined color="primary" sx={{ fontSize: 36 }} />
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              STUDENTAPP
            </Typography>
          </Box>

          <Typography variant="h4" sx={{ fontWeight: 700 }} gutterBottom>
            Welcome back
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
            Sign in to your account to continue
          </Typography>

          {error && (
            <Alert severity="error" sx={{ mb: 3 }}>
              {error}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              label="Email address"
              type="email"
              required
              fullWidth
              margin="normal"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <MailOutlined fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                },
              }}
            />
            <TextField
              label="Password"
              type={showPassword ? 'text' : 'password'}
              required
              fullWidth
              margin="normal"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockOutlined fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        edge="end"
                        size="small"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
            />

            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                mt: 1,
                mb: 3,
              }}
            >
              <FormControlLabel
                control={
                  <Checkbox
                    size="small"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                }
                label={
                  <Typography variant="body2">Remember me</Typography>
                }
              />
              <Link href="#" variant="body2" onClick={(e) => e.preventDefault()}>
                Forgot password?
              </Link>
            </Box>

            <Button
              type="submit"
              variant="contained"
              fullWidth
              size="large"
              disabled={loading}
              sx={{
                py: 1.5,
                fontWeight: 700,
                textTransform: 'none',
                fontSize: '1rem',
                boxShadow: 3,
              }}
            >
              {loading ? (
                <CircularProgress size={22} color="inherit" />
              ) : (
                'Sign In'
              )}
            </Button>
          </Box>

          {import.meta.env.DEV && <>
          <Divider sx={{ my: 4 }}>
            <Typography variant="caption" color="text.secondary">
              DEMO ACCESS
            </Typography>
          </Divider>

          <Card variant="outlined" sx={{ bgcolor: 'action.hover' }}>
            <CardContent sx={{ py: 2, '&:last-child': { pb: 2 } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                <AdminPanelSettingsOutlined fontSize="small" color="action" />
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  admin@school.com
                </Typography>
              </Box>
              <Typography variant="caption" color="text.secondary">
                Password: admin123 · Teacher: teacher@school.com / teacher123
              </Typography>
            </CardContent>
          </Card>
          </>}
        </Box>
      </Box>
    </Box>
  );
}
