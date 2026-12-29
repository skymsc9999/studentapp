import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createTheme, Drawer, Menu, MenuItem, ThemeProvider, useMediaQuery } from '@mui/material';
import {
  ArticleRounded,
  CalendarMonthRounded,
  ChecklistRounded,
  ChevronRightRounded,
  DarkModeOutlined,
  DashboardRounded,
  GroupRounded,
  KeyboardArrowDownRounded,
  LightModeOutlined,
  LogoutRounded,
  MenuBookRounded,
  MenuRounded,
  NotificationsRounded,
  PictureAsPdfRounded,
  SchoolRounded,
  SearchRounded,
  TimerRounded,
  AssessmentRounded,
  FactCheckRounded,
  ViewSidebarOutlined,
} from '@mui/icons-material';
import type { User } from '../api';
import { useStudy } from './study';
import '@fontsource-variable/dm-sans';
import './dashboard.css';

const pages = [
  ['dashboard', 'Dashboard', DashboardRounded],
  ['syllabus', 'Syllabus Tracker', ChecklistRounded],
  ['focus', 'Focus Timer', TimerRounded],
  ['mock', 'Mock Test Analyzer', AssessmentRounded],
  ['errors', 'Error Log', FactCheckRounded],
  ['timetable', 'Timetable', CalendarMonthRounded],
  ['students', 'Students', GroupRounded],
  ['topics', 'Topics', MenuBookRounded],
  ['sheets', 'Smart Revision Sheets', ArticleRounded],
  ['pdf', 'PDF Viewer', PictureAsPdfRounded],
] as const;
export type Page = (typeof pages)[number][0];

interface Props {
  user: User;
  page: Page;
  onNavigate: (page: Page) => void;
  children: ReactNode;
  onLogout: () => void;
}

export default function DashboardLayout({ user, page, onNavigate, children, onLogout }: Props) {
  const mobile = useMediaQuery('(max-width: 900px)');
  const [drawer, setDrawer] = useState(false);
  const [fold, setFold] = useState(false);
  const compact = !mobile && fold;
  const [dark, setDark] = useState(() => localStorage.getItem('dashboard-mode') === 'dark');
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; account: boolean } | null>(null);
  const { data } = useStudy();
  const due = data.queue.filter((q) => q.status !== 'Completed' && q.due_date <= data.today).length;
  const logged = data.totals.reduce((sum, t) => sum + t.today, 0);
  const theme = useMemo(
    () =>
      createTheme({
        palette: { mode: dark ? 'dark' : 'light' },
        typography: { fontFamily: '"DM Sans Variable", sans-serif' },
      }),
    [dark],
  );
  const matches = pages.filter(
    ([id, label]) => id !== 'students' && label.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const go = (id: Page) => {
    setQuery('');
    setMenu(null);
    setDrawer(false);
    onNavigate(id);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (e.key !== '/' || (e.target as HTMLElement).closest('input,textarea,[contenteditable]')) return;
      e.preventDefault();
      setFold(false);
      setDrawer(true);
      requestAnimationFrame(() => input.current?.focus());
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  const percent = Math.min(100, (logged / (data.goal * 60)) * 100);
  const sidebar = (
    <aside className="side">
      <div className="brand row">
        {!compact && (
          <button onClick={() => go('dashboard')} className="row">
            <SchoolRounded />
            StudentApp
          </button>
        )}
        <button aria-label="Toggle sidebar" onClick={() => (mobile ? setDrawer(false) : setFold(!fold))}>
          <ViewSidebarOutlined />
        </button>
      </div>
      {compact ? (
        <button
          aria-label="Search navigation"
          onClick={() => {
            setFold(false);
            requestAnimationFrame(() => input.current?.focus());
          }}
        >
          <SearchRounded />
        </button>
      ) : (
        <label className="search row">
          <SearchRounded />
          <input
            type="search"
            aria-label="Search navigation"
            placeholder="Search"
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && matches.length) go(matches[0][0]);
              if (e.key === 'Escape') setQuery('');
            }}
          />
          {!query && <kbd>/</kbd>}
        </label>
      )}
      <nav>
        {['Navigation', 'Resources'].map((title, index) => {
          const links = pages
            .slice(index ? 5 : 0, index ? undefined : 5)
            .filter((p) => p[0] !== 'students' && matches.includes(p));
          return (
            links.length > 0 && (
              <section key={title}>
                {!compact && <small>{title}</small>}
                {links.map(([id, label, Icon]) => (
                  <button
                    key={id}
                    className={`row link ${id}`}
                    title={label}
                    aria-label={label}
                    aria-current={page === id ? 'page' : undefined}
                    onClick={() => go(id)}
                  >
                    <Icon />
                    {!compact && label}
                  </button>
                ))}
              </section>
            )
          );
        })}
        {!matches.length && <p>No matching pages</p>}
      </nav>
      {!compact && (
        <div className="goal">
          <SchoolRounded />
          <strong>Daily study goal</strong>
          <span>
            {Number((logged / 60).toFixed(2))} / {data.goal} hours logged
          </span>
          <div>
            <i style={{ width: `${percent}%` }} />
          </div>
          <button onClick={() => go('focus')}>
            Start focus <ChevronRightRounded />
          </button>
        </div>
      )}
      <button
        className="toggle row"
        aria-label="Dark mode"
        role="switch"
        aria-checked={dark}
        onClick={() => {
          localStorage.setItem('dashboard-mode', dark ? 'light' : 'dark');
          setDark(!dark);
        }}
      >
        <LightModeOutlined />
        {!compact && (
          <>
            <i />
            <DarkModeOutlined />
          </>
        )}
      </button>
    </aside>
  );
  return (
    <ThemeProvider theme={theme}>
      <div className={`workspace ${compact ? 'fold' : ''}`} data-dark={dark}>
        {mobile ? (
          <Drawer
            open={drawer}
            onClose={() => setDrawer(false)}
            slotProps={{
              paper: {
                className: 'workspace mobile-side',
                'data-dark': String(dark),
              } as React.HTMLAttributes<HTMLDivElement>,
            }}
          >
            {sidebar}
          </Drawer>
        ) : (
          sidebar
        )}
        <main>
          <header className="top row">
            {mobile && (
              <button aria-label="Open sidebar" onClick={() => setDrawer(true)}>
                <MenuRounded />
              </button>
            )}
            <h1>{pages.find((p) => p[0] === page)?.[1]}</h1>
            <button className="action row" onClick={() => go('timetable')}>
              <CalendarMonthRounded />
              Timetable
            </button>
            <button
              className="bell"
              aria-label="Study reminders"
              onClick={(e) => setMenu({ anchor: e.currentTarget, account: false })}
            >
              <NotificationsRounded />
              {!!due && <i />}
            </button>
            <button
              className="account row"
              aria-label="Account menu"
              onClick={(e) => setMenu({ anchor: e.currentTarget, account: true })}
            >
              <b>
                {user.name
                  .split(' ')
                  .map((s) => s[0])
                  .slice(0, 2)
                  .join('')}
              </b>
              <span>
                {user.name}
                <small>{user.email}</small>
              </span>
              <KeyboardArrowDownRounded />
            </button>
          </header>
          <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
            {menu?.account ? (
              [
                <MenuItem key="students" onClick={() => go('students')}>
                  Students
                </MenuItem>,
                <MenuItem key="logout" onClick={onLogout}>
                  <LogoutRounded sx={{ mr: 1 }} />
                  Sign out
                </MenuItem>,
              ]
            ) : (
              <MenuItem onClick={() => go('syllabus')}>{due} chapter reviews due</MenuItem>
            )}
          </Menu>
          {children}
          <footer className="row">
            <span>© StudentApp</span>
            <button onClick={() => go('pdf')}>NCERT Library · XI & XII</button>
          </footer>
        </main>
      </div>
    </ThemeProvider>
  );
}
