// Map shared NCERT chapters without changing IDs referenced by older timetables.
export const STUDY_SCHEMA = `
CREATE VIEW IF NOT EXISTS study_catalog AS
WITH mapped AS (
  SELECT c.id, c.title AS name, c.completed, c.order_index,
    CASE WHEN s.name IN ('Botany','Zoology') THEN 'Biology' ELSE s.name END AS subject,
    CASE WHEN c.order_index <= CASE s.name WHEN 'Physics' THEN 14 WHEN 'Botany' THEN 11 ELSE 9 END
      THEN 11 ELSE 12 END AS class_level
  FROM chapters c JOIN subjects s ON c.subject_id=s.id
)
SELECT *, min(id) OVER (PARTITION BY subject,class_level,name) AS canonical_id,
  CASE WHEN name IN ('Laws of Motion','Current Electricity','Ray Optics and Optical Instruments',
    'Chemical Bonding and Molecular Structure','Equilibrium','Coordination Compounds',
    'Cell: The Unit of Life','Human Reproduction','Principles of Inheritance and Variation',
    'Molecular Basis of Inheritance') THEN 'High'
    WHEN name IN ('Polymers','Chemistry in Everyday Life','Environmental Issues','Reproduction in Organisms',
      'Digestion and Absorption') THEN 'Low' ELSE 'Medium' END AS weightage
FROM mapped;
CREATE TABLE IF NOT EXISTS chapter_progress (
  user_id INTEGER NOT NULL REFERENCES users(id),
  chapter_id INTEGER NOT NULL REFERENCES chapters(id),
  confidence_rating INTEGER NOT NULL DEFAULT 1 CHECK(confidence_rating BETWEEN 1 AND 5),
  pyqs_solved INTEGER NOT NULL DEFAULT 0 CHECK(pyqs_solved >= 0),
  total_minutes_logged INTEGER NOT NULL DEFAULT 0,
  initial_date TEXT,
  PRIMARY KEY(user_id,chapter_id)
);
CREATE TABLE IF NOT EXISTS study_sessions (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
  chapter_id INTEGER NOT NULL REFERENCES chapters(id), start_time TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK(duration_minutes > 0),
  activity_type TEXT NOT NULL CHECK(activity_type IN ('Active','Passive')),
  is_exam_window INTEGER NOT NULL, request_id TEXT NOT NULL,
  UNIQUE(user_id, request_id)
);
CREATE TABLE IF NOT EXISTS revision_queue (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
  chapter_id INTEGER NOT NULL REFERENCES chapters(id), due_date TEXT NOT NULL,
  interval_day INTEGER NOT NULL CHECK(interval_day IN (1,3,7,21)),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Overdue','Completed')),
  UNIQUE(user_id,chapter_id,interval_day)
);
CREATE TABLE IF NOT EXISTS error_log (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
  chapter_id INTEGER NOT NULL REFERENCES chapters(id), question_summary TEXT NOT NULL,
  mistake_type TEXT NOT NULL CHECK(mistake_type IN ('Conceptual','Calculation','NCERT_Line')),
  correction TEXT NOT NULL, created_at TEXT NOT NULL, reviewed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS error_owner ON error_log(user_id,created_at);
CREATE TABLE IF NOT EXISTS mock_tests (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
  start_time TEXT NOT NULL, is_exam_window INTEGER NOT NULL,
  biology_seconds INTEGER NOT NULL, chemistry_seconds INTEGER NOT NULL,
  physics_seconds INTEGER NOT NULL, review_seconds INTEGER NOT NULL,
  questions INTEGER NOT NULL, UNIQUE(user_id,start_time)
);
`;
