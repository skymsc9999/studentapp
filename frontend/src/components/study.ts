import { createContext, useContext } from 'react';
export const subjects = ['Physics', 'Chemistry', 'Biology'] as const;
export const palette = ['#8554ed', '#f39924', '#05ad86', '#708198'];
export const mistakes = {
  Conceptual: 'Conceptual gap',
  Calculation: 'Calculation / silly error',
  NCERT_Line: 'NCERT line missed',
};
export const panel = {
  p: { xs: 2, md: 2.5 },
  borderRadius: 4,
  boxShadow: '0 2px 7px #19264106',
  minWidth: 0,
};
export const flex = { display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' };
export const grid = {
  display: 'grid',
  gap: 2,
  gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'repeat(2,minmax(0,1fr))' },
};
export const heading = { fontSize: 17, fontWeight: 750, letterSpacing: '-.03em' };
export const duration = (m: number) => `${Math.floor(Math.round(m) / 60)}h ${Math.round(m) % 60}m`;
export const clock = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
export const stamp = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
export interface Chapter {
  id: number;
  name: string;
  subject: (typeof subjects)[number];
  class_level: number;
  weightage: string;
  confidence_rating: number;
  pyqs_solved: number;
  total_minutes_logged: number;
  completed: number;
  initial_date: string | null;
}
export interface Mock {
  id: number;
  start_time: string;
  biology_seconds: number;
  chemistry_seconds: number;
  physics_seconds: number;
  review_seconds: number;
  questions: number;
  is_exam_window: number;
}
export interface Study {
  goal: number;
  today: string;
  chapters: Chapter[];
  mocks: Mock[];
  history: {
    id: number;
    canonical_id: number;
    section: string;
    notes: string | null;
    status: string;
    revision_count: number;
  }[];
  queue: { id: number; chapter_id: number; due_date: string; interval_day: number; status: string }[];
  errors: {
    id: number;
    chapter_id: number;
    question_summary: string;
    mistake_type: keyof typeof mistakes;
    correction: string;
    created_at: string;
    reviewed: number;
  }[];
  totals: { subject: string; total: number; today: number }[];
  activity: { type: string; count: number; ready: number; week: number }[];
  recent: {
    id: number;
    chapter_id: number;
    start_time: string;
    duration_minutes: number;
    activity_type: string;
    is_exam_window: number;
  }[];
}
interface Context {
  data: Study;
  userId: number;
  busy: boolean;
  run: (path?: string, body?: object, method?: string) => Promise<boolean>;
  chapter: (id: number) => Chapter;
}
export const StudyContext = createContext<Context | null>(null);
export const useStudy = () => useContext(StudyContext)!;
