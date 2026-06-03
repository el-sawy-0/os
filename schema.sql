================================================================================
OS EXAM SIMULATOR — DATABASE SCHEMA & QUERIES
================================================================================

================================================================================
1. DDL SCRIPT (POSTGRESQL)
================================================================================

-- ---------------------------------------------------------------------------
-- 1. USERS
-- ---------------------------------------------------------------------------
CREATE TABLE users (
    email       VARCHAR(255)   NOT NULL,
    created_at  TIMESTAMPTZ    NOT NULL DEFAULT now(),

    CONSTRAINT pk_users  PRIMARY KEY (email),
    CONSTRAINT ck_users_email_format
        CHECK (email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')
);

-- ---------------------------------------------------------------------------
-- 2. EXAM_MODELS
-- ---------------------------------------------------------------------------
CREATE TABLE exam_models (
    model_id    SMALLINT       NOT NULL,
    model_name  VARCHAR(100)   NOT NULL,
    total_marks SMALLINT       NOT NULL DEFAULT 40,
    created_at  TIMESTAMPTZ    NOT NULL DEFAULT now(),

    CONSTRAINT pk_exam_models        PRIMARY KEY (model_id),
    CONSTRAINT ck_exam_models_total  CHECK (total_marks > 0),
    CONSTRAINT uq_exam_models_name   UNIQUE (model_name)
);

-- ---------------------------------------------------------------------------
-- 3. QUESTIONS
-- ---------------------------------------------------------------------------
CREATE TABLE questions (
    question_id     SERIAL         PRIMARY KEY,
    model_id        SMALLINT       NOT NULL,
    question_number SMALLINT       NOT NULL,
    section         VARCHAR(50)    NOT NULL,
    topic           VARCHAR(100)   NOT NULL,
    question_type   VARCHAR(20)    NOT NULL,
    marks           SMALLINT       NOT NULL DEFAULT 1,
    question_text   TEXT           NOT NULL,
    options         JSONB,                       -- NULL for Analytical; MCQ: {"A":"..","B":"..",...}
    correct_answer  VARCHAR(255)   NOT NULL,
    explanation     TEXT,
    created_at      TIMESTAMPTZ    NOT NULL DEFAULT now(),

    CONSTRAINT fk_questions_model
        FOREIGN KEY (model_id)
        REFERENCES exam_models (model_id)
        ON DELETE CASCADE,

    CONSTRAINT ck_questions_type
        CHECK (question_type IN ('MCQ', 'Analytical')),

    CONSTRAINT ck_questions_marks
        CHECK (marks > 0),

    -- MCQs must have options; Analytical questions may omit them
    CONSTRAINT ck_questions_options
        CHECK (
            (question_type = 'MCQ'     AND options IS NOT NULL)
            OR
            (question_type = 'Analytical')
        ),

    -- One question number per model — no duplicates within an exam
    CONSTRAINT uq_questions_model_qnum
        UNIQUE (model_id, question_number)
);

-- Index: fetch all questions for a given model (exam-session hot path)
CREATE INDEX idx_questions_model_id
    ON questions (model_id);

-- Index: filter by section/topic within a model (analytics)
CREATE INDEX idx_questions_section_topic
    ON questions (model_id, section, topic);

-- ---------------------------------------------------------------------------
-- 4. STUDENT_HISTORY
-- ---------------------------------------------------------------------------
CREATE TABLE student_history (
    history_id         BIGSERIAL      PRIMARY KEY,
    email              VARCHAR(255)   NOT NULL,
    model_id           SMALLINT       NOT NULL,
    score              SMALLINT       NOT NULL,
    submitted_answers  JSONB          NOT NULL,  -- {"1":"A","2":"B","3":"C",...}
    completed_at       TIMESTAMPTZ    NOT NULL DEFAULT now(),

    CONSTRAINT fk_history_user
        FOREIGN KEY (email)
        REFERENCES users (email)
        ON DELETE CASCADE,

    CONSTRAINT fk_history_model
        FOREIGN KEY (model_id)
        REFERENCES exam_models (model_id)
        ON DELETE RESTRICT,       -- never lose history if a model is referenced

    CONSTRAINT ck_history_score
        CHECK (score >= 0),

    -- CRITICAL: one attempt per model per student — prevents re-assignment
    CONSTRAINT uq_history_email_model
        UNIQUE (email, model_id)
);

-- Index: the "randomization query" hot path — finds models NOT yet taken
-- The UNIQUE constraint above already creates a composite index on (email, model_id),
-- but we add a covering index that includes completed_at for dashboard queries.
CREATE INDEX idx_history_email_completed
    ON student_history (email, completed_at DESC);


================================================================================
2. THE CRITICAL RANDOMIZATION QUERY
================================================================================

-- Select a random exam model the student has NEVER completed
SELECT m.model_id, m.model_name, m.total_marks
FROM   exam_models m
WHERE  NOT EXISTS (
    SELECT 1
    FROM   student_history sh
    WHERE  sh.email   = :student_email
      AND  sh.model_id = m.model_id
)
ORDER BY RANDOM()
LIMIT  1;

-- WHY THIS IS FAST:
-- The composite unique index on (email, model_id) allows the NOT EXISTS 
-- subquery to execute as an Index Only Scan (zero heap fetches). 
-- NOT EXISTS short-circuits per row and handles NULL correctly.
-- Full seq scan on exam_models (only 10 rows) is trivial.


================================================================================
3. SEED DATA EXAMPLE
================================================================================

-- Users
INSERT INTO users (email) VALUES
    ('alice@university.edu'),
    ('bob@university.edu');

-- Exam Models (10 models, 40 marks each)
INSERT INTO exam_models (model_id, model_name, total_marks) VALUES
    (1,  'OS Full Exam - Model 1',  40),
    (2,  'OS Full Exam - Model 2',  40),
    (3,  'OS Full Exam - Model 3',  40),
    (4,  'OS Full Exam - Model 4',  40),
    (5,  'OS Full Exam - Model 5',  40),
    (6,  'OS Full Exam - Model 6',  40),
    (7,  'OS Full Exam - Model 7',  40),
    (8,  'OS Full Exam - Model 8',  40),
    (9,  'OS Full Exam - Model 9',  40),
    (10, 'OS Full Exam - Model 10', 40);

-- Sample MCQ Question
INSERT INTO questions (model_id, question_number, section, topic, question_type, marks,
                       question_text, options, correct_answer, explanation) VALUES
(1, 1, 'Process Management', 'Scheduling', 'MCQ', 2,
 'Which scheduling algorithm is provably optimal for minimizing average waiting time?',
 '{"A":"First-Come, First-Served",
   "B":"Shortest Job First",
   "C":"Round Robin",
   "D":"Priority Scheduling"}',
 'B',
 'SJF minimizes average waiting time because shorter jobs do not wait behind longer ones.');

-- Sample Analytical Question
INSERT INTO questions (model_id, question_number, section, topic, question_type, marks,
                       question_text, options, correct_answer, explanation) VALUES
(1, 21, 'Memory Management', 'Paging', 'Analytical', 5,
 'Given a system with 32-bit logical addresses, 4 KB page size, and 64 MB physical memory, calculate: (a) number of pages in logical address space, (b) number of frames in physical memory, (c) page table size in bytes assuming 4-byte entries.',
 NULL,
 '(a) 2^32 / 4KB = 1,048,576 pages. (b) 64 MB / 4 KB = 16,384 frames. (c) 1,048,576 x 4 bytes = 4 MB.',
 'Apply the formulas: pages = 2^(logical_bits - page_offset_bits), frames = physical_mem / frame_size.');

-- Sample History Record
INSERT INTO student_history (email, model_id, score, submitted_answers) VALUES
('alice@university.edu', 1, 34,
 '{"1":"B","2":"A","3":"C","4":"B","5":"D","21":"Partial - calculated pages correctly, frames wrong"}');


================================================================================
4. MYSQL COMPATIBILITY NOTES
================================================================================

If deploying on MySQL 8.0+, make these four substitutions:

| PostgreSQL         | MySQL                           |
|--------------------|---------------------------------|
| SERIAL / BIGSERIAL | INT AUTO_INCREMENT / BIGINT AUTO_INCREMENT |
| TIMESTAMPTZ        | DATETIME(3)                     |
| JSONB              | JSON                            |
| email ~ '...'      | Drop the CHECK or use a trigger with REGEXP_LIKE() |

All indexes, foreign keys, and the unique constraint translate directly.