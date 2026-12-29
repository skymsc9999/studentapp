const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export interface User {
  id: number;
  name: string;
  email: string;
}

export interface Student {
  id: number;
  name: string;
  email: string;
  grade: number;
}

export interface LoginResponse {
  accessToken: string;
  user: User;
}

export interface Topic {
  kind: 'chapter' | 'section';
  chapter: number;
  chapterTitle: string;
  number?: string;
  title: string;
  excerpt?: string;
}

export interface TopicsResult {
  book: string;
  topics: Topic[];
}

export interface PdfFileEntry {
  file: string;
  book: string;
  subject: string;
  level: string;
  part?: string;
  chapter: number;
  title: string;
}

export interface SyllabusChapter {
  id: number;
  title: string;
  orderIndex: number;
  completed: boolean;
  status: 'pending' | 'learning' | 'done' | 'needs_revision';
  notes: string | null;
  revisionCount: number;
}

export interface SyllabusSubject {
  id: number;
  name: string;
  orderIndex: number;
  total: number;
  completed: number;
  chapters: SyllabusChapter[];
}

export interface LibrarySection {
  number: string;
  title: string;
}

export interface LibraryChapter {
  chapter: number;
  title: string;
  sections: LibrarySection[];
}

export interface LibraryBook {
  dir: string;
  subject: string;
  level: string;
  part?: string;
  chapters: LibraryChapter[];
}

export interface LibraryTopicsResult {
  books: LibraryBook[];
}

export interface PlanConfig {
  examDate: string;
  dailyHours: number;
}

export interface PlanSummary {
  examDate: string;
  dailyHours: number;
  daysLeft: number;
  totalChapters: number;
  done: number;
  learning: number;
  needsRevision: number;
  pending: number;
  hoursAllTime: number;
  hoursToday: number;
  hoursLast7: { date: string; minutes: number }[];
  plannedTodayMinutes: number;
}

export interface StudyLog {
  id: number;
  date: string;
  subjectId: number;
  subjectName: string;
  chapterId: number | null;
  chapterTitle: string | null;
  minutes: number;
  note: string | null;
}

export interface TimetableEntry {
  id: number;
  date: string;
  subjectId: number;
  subjectName: string;
  chapterId: number | null;
  chapterTitle: string | null;
  minutes: number;
  status: 'planned' | 'done' | 'missed';
  note: string | null;
}

let token: string | null = localStorage.getItem('token');

export function setToken(value: string | null) {
  token = value;
  if (value) {
    localStorage.setItem('token', value);
  } else {
    localStorage.removeItem('token');
  }
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...init,
  });
  if (!res.ok) {
    if (res.status === 401) {
      setToken(null);
      localStorage.removeItem('user');
      window.location.reload();
    }
    let message = `Request failed: ${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body?.message) message = body.message;
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export interface Revision {
  status: 'New' | 'Learning' | 'Needs revision' | 'Completed';
  difficulty: 'Unset' | 'Easy' | 'Medium' | 'Hard';
  priority: 'Low' | 'Normal' | 'High';
  minutes: number;
  notes: string;
  mistakes: string;
  started: string;
  reviews: string[];
  correct: number;
  attempts: number;
  wrong: number[];
}

export const api = {
  getRevision: () => request<Record<string,Revision>>('/revision'),
  saveRevision: (topic:string, sheet: Revision) =>
    request<void>(`/revision/${topic}`, {method:'PUT', body:JSON.stringify(sheet)}),
  login: (email: string, password: string) =>
    request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  getStudents: () => request<Student[]>('/students'),
  createStudent: (student: Omit<Student, 'id'>) =>
    request<Student>('/students', {
      method: 'POST',
      body: JSON.stringify(student),
    }),
  deleteStudent: (id: number) =>
    request<void>(`/students/${id}`, { method: 'DELETE' }),
  getTopics: () => request<TopicsResult>('/topics'),
  getLibraryTopics: () => request<LibraryTopicsResult>('/topics/library'),
  getPdfFiles: () => request<PdfFileEntry[]>('/pdf/files'),
  getSyllabus: () => request<SyllabusSubject[]>('/syllabus'),
  setChapterCompleted: (id: number, completed: boolean) =>
    request<SyllabusChapter>(`/chapters/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ completed }),
    }),
  setChapterState: (
    id: number,
    patch: { status?: string; notes?: string | null; revise?: boolean },
  ) =>
    request<SyllabusChapter>(`/chapters/${id}/state`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  getPlanConfig: () => request<PlanConfig>('/plan/config'),
  setPlanConfig: (patch: { examDate?: string; dailyHours?: number }) =>
    request<PlanConfig>('/plan/config', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  getPlanSummary: () => request<PlanSummary>('/plan/summary'),
  generatePlan: () =>
    request<{ created: number; days: number; examDate: string }>(
      '/plan/generate',
      { method: 'POST' },
    ),
  getStudyLogs: (from: string, to: string) =>
    request<StudyLog[]>(`/plan/study-logs?from=${from}&to=${to}`),
  createStudyLog: (log: {
    date: string;
    subjectId: number;
    chapterId?: number | null;
    minutes: number;
    note?: string;
  }) =>
    request<StudyLog>('/plan/study-logs', {
      method: 'POST',
      body: JSON.stringify(log),
    }),
  deleteStudyLog: (id: number) =>
    request<void>(`/plan/study-logs/${id}`, { method: 'DELETE' }),
  getTimetable: (from: string, to: string) =>
    request<TimetableEntry[]>(`/timetable?from=${from}&to=${to}`),
  generateTimetable: (from: string, days: number) =>
    request<{ created: number }>('/timetable/generate', {
      method: 'POST',
      body: JSON.stringify({ from, days }),
    }),
  updateTimetableEntry: (
    id: number,
    patch: { status?: string; minutes?: number; note?: string },
  ) =>
    request<TimetableEntry>(`/timetable/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  async getPdfObjectUrl(file: string): Promise<string> {
    const res = await fetch(`${API_URL}/pdf/file/${file}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error(`Failed to load PDF: ${res.status}`);
    }
    return URL.createObjectURL(await res.blob());
  },
};
