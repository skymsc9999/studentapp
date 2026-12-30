import { lazy, Suspense, useState } from 'react';
import { CssBaseline } from '@mui/material';
import { setToken } from './api';
import type { User } from './api';
import DashboardLayout from './components/DashboardLayout';
import type { Page } from './components/DashboardLayout';
import PdfPage from './components/PdfPage';
import { PdfClock, PdfStudyTools } from './components/PdfStudy';
import SignIn from './components/SignIn';
import StudentsPage from './components/StudentsPage';
import { StudyProvider } from './components/StudyProvider';
import { Timers } from './components/Timers';
import ErrorLog from './components/ErrorLog';
import SyllabusPage from './components/SyllabusPage';
import TimetablePage from './components/TimetablePage';

const TopicsPage = lazy(() => import('./components/TopicsPage'));
const SheetsPage = lazy(() => import('./components/SheetsPage'));
const DashboardPage = lazy(() => import('./components/DashboardPage'));

function App() {
  const [user, setUser] = useState<User | null>(() => {
    const stored = localStorage.getItem('user');
    return stored ? (JSON.parse(stored) as User) : null;
  });
  const [page, setPage] = useState<Page>(location.hash === '#revision' ? 'sheets' : 'dashboard');
  const [sheet, setSheet] = useState('keph-3-9');

  const handleLogout = () => {
    setPage('dashboard');
    setToken(null);
    localStorage.removeItem('user');
    setUser(null);
  };

  if (!user) {
    return (
      <>
        <CssBaseline />
        <SignIn
          onLogin={(u) => {
            setUser(u);
          }}
        />
      </>
    );
  }

  return (
    <>
      <CssBaseline />
      <StudyProvider key={user.id} userId={user.id}>
        <DashboardLayout user={user} page={page} onNavigate={setPage} onLogout={handleLogout}>
          <Timers page={page} go={setPage} />
          {page === 'dashboard' && (
            <Suspense fallback="Loading analytics…">
              <DashboardPage go={setPage} />
            </Suspense>
          )}
          {page === 'errors' && <ErrorLog />}
          {page === 'syllabus' && <SyllabusPage />}
          {page === 'timetable' && <TimetablePage />}
          {page === 'students' && <StudentsPage />}
          {page === 'topics' && (
            <Suspense fallback="Loading topics…">
              <TopicsPage
                onRevise={(id) => {
                  setSheet(id);
                  setPage('sheets');
                  window.scrollTo(0, 0);
                }}
              />
            </Suspense>
          )}
          {page === 'sheets' && (
            <Suspense fallback="Loading workbook…">
              <SheetsPage selected={sheet} onSelect={setSheet} />
            </Suspense>
          )}
          {page === 'pdf' && (
            <PdfPage
              userId={user.id}
              tools={(file, p, quote) => (
                <PdfStudyTools userId={user.id} file={file} page={p} quote={quote} />
              )}
              timer={(file) => <PdfClock userId={user.id} file={file} />}
            />
          )}
        </DashboardLayout>
      </StudyProvider>
    </>
  );
}

export default App;
