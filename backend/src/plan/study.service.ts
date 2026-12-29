import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import type Database from 'better-sqlite3';

export const istDay = (date = new Date()) =>
  new Date(date.getTime() + 330 * 60000).toISOString().slice(0, 10);

// Measure readiness by start time, including the entire 17:20 minute.
export function examWindow(start: Date) {
  const minutes =
    (start.getUTCHours() * 60 + start.getUTCMinutes() + 330) % 1440;
  return minutes >= 840 && minutes <= 1040;
}

function integer(n: unknown, min: number, max: number) {
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max)
    throw new BadRequestException(
      `Expected a whole number from ${min} to ${max}`,
    );
  return n;
}

function timestamp(value: unknown) {
  if (
    typeof value !== 'string' ||
    !Number.isFinite(Date.parse(value)) ||
    Date.parse(value) > Date.now() + 60000
  )
    throw new BadRequestException('Invalid session start');
  return new Date(value);
}

type Body = Record<string, unknown>;

@Injectable()
export class StudyService {
  private readonly sql: Database.Database;
  constructor(@InjectDrizzle() db: { $client: Database.Database }) {
    this.sql = db.$client;
  }

  overview(user: number) {
    const today = istDay();
    const goal = this.sql
      .prepare(
        "SELECT value FROM settings WHERE key IN (?, 'daily_hours') ORDER BY key='daily_hours' LIMIT 1",
      )
      .pluck()
      .get(`goal:${user}`);
    const chapters = this.sql
      .prepare(
        `
      WITH catalog AS (
        SELECT canonical_id AS id,subject,name,class_level,weightage,max(completed) AS completed
        FROM study_catalog GROUP BY canonical_id
      ), manual AS (
        SELECT canonical_id, sum(minutes) AS minutes FROM study_logs l
        JOIN study_catalog c ON l.chapter_id=c.id GROUP BY canonical_id
      )
      SELECT c.*,coalesce(p.confidence_rating,1) AS confidence_rating,
        coalesce(p.pyqs_solved,0) AS pyqs_solved, p.initial_date,
        coalesce(p.total_minutes_logged,0)+coalesce(m.minutes,0) AS total_minutes_logged
      FROM catalog c LEFT JOIN chapter_progress p ON c.id=p.chapter_id AND p.user_id=?
      LEFT JOIN manual m ON m.canonical_id=c.id
      ORDER BY c.class_level,c.id`,
      )
      .all(user);
    const history = this.sql
      .prepare(
        `SELECT c.id,c.canonical_id,s.name AS section,cs.notes,cs.status,cs.revision_count
      FROM study_catalog c JOIN chapters ch ON ch.id=c.id JOIN subjects s ON s.id=ch.subject_id
      JOIN chapter_states cs ON cs.chapter_id=c.id`,
      )
      .all();
    const queue = this.sql
      .prepare(
        `SELECT id, chapter_id, due_date, interval_day,
      CASE WHEN status='Completed' THEN status WHEN due_date<? THEN 'Overdue' ELSE 'Pending' END AS status
      FROM revision_queue WHERE user_id=? ORDER BY due_date,id`,
      )
      .all(today, user);
    const errors = this.sql
      .prepare(
        `SELECT id,chapter_id,question_summary,mistake_type,correction,
      created_at,reviewed FROM error_log WHERE user_id=? ORDER BY id DESC`,
      )
      .all(user);
    const mocks = this.sql
      .prepare(
        `SELECT id,start_time,is_exam_window,biology_seconds,chemistry_seconds,
      physics_seconds,review_seconds,questions FROM mock_tests WHERE user_id=? ORDER BY start_time DESC`,
      )
      .all(user);
    // Manual logs predate activity classification. Include them in hours, not in the practice ratio.
    const totals = this.sql
      .prepare(
        `WITH logged AS (
      SELECT c.subject, s.duration_minutes AS minutes,date(start_time,'+330 minutes') AS day
        FROM study_sessions s JOIN study_catalog c ON c.id=s.chapter_id WHERE user_id=@user
      UNION ALL SELECT CASE WHEN s.name IN ('Botany','Zoology') THEN 'Biology' ELSE s.name END,
        l.minutes,l.date FROM study_logs l JOIN subjects s ON s.id=l.subject_id
      UNION ALL SELECT 'Biology',biology_seconds/60.0,date(start_time,'+330 minutes') FROM mock_tests WHERE user_id=@user
      UNION ALL SELECT 'Chemistry',chemistry_seconds/60.0,date(start_time,'+330 minutes') FROM mock_tests WHERE user_id=@user
      UNION ALL SELECT 'Physics',physics_seconds/60.0,date(start_time,'+330 minutes') FROM mock_tests WHERE user_id=@user
      UNION ALL SELECT 'Mock review',review_seconds/60.0,date(start_time,'+330 minutes') FROM mock_tests WHERE user_id=@user
    ) SELECT subject,sum(minutes) AS total,sum(CASE WHEN day=@today THEN minutes ELSE 0 END) AS today
      FROM logged WHERE day<=@today GROUP BY subject`,
      )
      .all({ user, today });
    const activity = this.sql
      .prepare(
        `WITH events AS (
      SELECT activity_type AS type,duration_minutes AS minutes,is_exam_window,start_time FROM study_sessions WHERE user_id=@user
      UNION ALL SELECT 'Active',(biology_seconds+chemistry_seconds+physics_seconds+review_seconds)/60.0,
        is_exam_window,start_time FROM mock_tests WHERE user_id=@user
    ) SELECT type, count(*) AS count, sum(is_exam_window) AS ready,
       sum(CASE WHEN date(start_time,'+330 minutes') BETWEEN date(@today,'-6 days') AND @today THEN minutes ELSE 0 END) AS week
       FROM events GROUP BY type`,
      )
      .all({ user, today });
    const recent = this.sql
      .prepare(
        `SELECT id,chapter_id,start_time,duration_minutes,activity_type,is_exam_window
      FROM study_sessions WHERE user_id=? ORDER BY id DESC LIMIT 8`,
      )
      .all(user);
    return {
      today,
      goal: Number(goal ?? 14),
      chapters,
      queue,
      errors,
      mocks,
      totals,
      activity,
      recent,
      history,
    };
  }

  private chapter(id: unknown) {
    const chapter = integer(id, 1, Number.MAX_SAFE_INTEGER);
    if (
      !this.sql
        .prepare('SELECT 1 FROM study_catalog WHERE id=? AND id=canonical_id')
        .get(chapter)
    )
      throw new NotFoundException('Chapter not found');
    return chapter;
  }

  private schedule(user: number, id: number, day: string) {
    const changed = this.sql
      .prepare(
        `INSERT INTO chapter_progress(user_id,chapter_id,initial_date) VALUES(?,?,?)
      ON CONFLICT(user_id,chapter_id) DO UPDATE SET initial_date=excluded.initial_date WHERE initial_date IS NULL`,
      )
      .run(user, id, day).changes;
    if (changed) {
      const insert = this.sql
        .prepare(`INSERT INTO revision_queue(user_id,chapter_id,due_date,interval_day)
        VALUES(?,?,date(?,?),?)`);
      for (const offset of [1, 3, 7, 21])
        insert.run(user, id, day, `+${offset} days`, offset);
    }
  }

  update(user: number, chapter: number, body: Body) {
    const id = this.chapter(chapter);
    this.sql.transaction(() => {
      if (body?.complete === true) return this.schedule(user, id, istDay());
      const confidence =
        body?.confidence === undefined ? null : integer(body.confidence, 1, 5);
      const pyqs = body?.increment === true ? 1 : 0;
      if (!confidence && !pyqs)
        throw new BadRequestException('Choose confidence or add a PYQ');
      this.sql
        .prepare(
          `INSERT INTO chapter_progress(user_id,chapter_id,confidence_rating,pyqs_solved) VALUES(?,?,coalesce(?,1),?)
        ON CONFLICT(user_id,chapter_id) DO UPDATE SET confidence_rating=coalesce(?,confidence_rating),pyqs_solved=pyqs_solved+?`,
        )
        .run(user, id, confidence, pyqs, confidence, pyqs);
    })();
  }

  private log(
    user: number,
    id: number,
    start: Date,
    minutes: number,
    type: string,
    key: string,
  ) {
    const inserted = this.sql
      .prepare(
        `INSERT INTO study_sessions(user_id,chapter_id,start_time,duration_minutes,activity_type,is_exam_window,request_id)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,request_id) DO NOTHING`,
      )
      .run(
        user,
        id,
        start.toISOString(),
        minutes,
        type,
        Number(examWindow(start)),
        key,
      );
    if (inserted.changes)
      this.sql
        .prepare(
          `INSERT INTO chapter_progress(user_id,chapter_id,total_minutes_logged) VALUES(?,?,?)
      ON CONFLICT(user_id,chapter_id) DO UPDATE SET total_minutes_logged=total_minutes_logged+excluded.total_minutes_logged`,
        )
        .run(user, id, minutes);
    return inserted.changes;
  }

  session(user: number, body: Body) {
    const id = this.chapter(body?.chapterId);
    const start = timestamp(body.start);
    const minutes = integer(body.minutes, 1, 720);
    const type = body.activity;
    if (type !== 'Active' && type !== 'Passive')
      throw new BadRequestException('Invalid activity');
    this.sql.transaction(() => {
      const inserted = this.log(
        user,
        id,
        start,
        minutes,
        type,
        `focus:${start.toISOString()}`,
      );
      if (inserted && body.complete === true) this.schedule(user, id, istDay());
    })();
  }

  review(user: number, id: number) {
    this.sql.transaction(() => {
      const chapter = this.sql
        .prepare(
          `UPDATE revision_queue SET status='Completed'
        WHERE id=? AND user_id=? AND due_date<=? AND status!='Completed' RETURNING chapter_id`,
        )
        .pluck()
        .get(id, user, istDay());
      if (typeof chapter !== 'number')
        throw new BadRequestException('Review not due or already completed');
      this.log(user, chapter, new Date(), 30, 'Active', `revision:${id}`);
    })();
  }

  goal(user: number, hours: unknown) {
    if (
      typeof hours !== 'number' ||
      !Number.isInteger(hours * 4) ||
      hours < 0.25 ||
      hours > 24
    )
      throw new BadRequestException(
        'Use quarter-hour steps from 0.25 to 24 hours',
      );
    this.sql
      .prepare(
        `INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`,
      )
      .run(`goal:${user}`, String(hours));
  }

  mistake(user: number, body: Body) {
    const chapter = this.chapter(body?.chapterId);
    const { summary, type, correction } = body;
    if (
      typeof summary !== 'string' ||
      !summary.trim() ||
      summary.length > 2000 ||
      typeof correction !== 'string' ||
      correction.length > 2000 ||
      typeof type !== 'string' ||
      !['Conceptual', 'Calculation', 'NCERT_Line'].includes(type)
    )
      throw new BadRequestException('Invalid error entry');
    this.sql
      .prepare(
        `INSERT INTO error_log(user_id,chapter_id,question_summary,mistake_type,correction,created_at)
      VALUES(?,?,?,?,?,?)`,
      )
      .run(
        user,
        chapter,
        summary.trim(),
        type,
        correction.trim(),
        new Date().toISOString(),
      );
  }

  reviewed(user: number, id: number) {
    if (
      !this.sql
        .prepare('UPDATE error_log SET reviewed=1 WHERE id=? AND user_id=?')
        .run(id, user).changes
    )
      throw new NotFoundException('Error not found');
  }

  mock(user: number, body: Body) {
    const start = timestamp(body?.start);
    if (!Array.isArray(body.laps) || body.laps.length !== 4)
      throw new BadRequestException('Expected three rounds plus review');
    const laps = body.laps.map((n) => integer(n, 0, 12000));
    const total = laps.reduce((a, b) => a + b, 0);
    if (total < 1 || total > 12000)
      throw new BadRequestException('Invalid exam duration');
    this.sql
      .prepare(
        `INSERT INTO mock_tests(user_id,start_time,is_exam_window,biology_seconds,chemistry_seconds,
      physics_seconds,review_seconds,questions) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(user_id,start_time) DO NOTHING`,
      )
      .run(
        user,
        start.toISOString(),
        Number(examWindow(start)),
        ...laps,
        integer(body.questions, 0, 200),
      );
  }
}
