/**
 * ==========================================================
 *  FULL EXAM MODELS — BACKEND API (Single File Implementation)
 * ==========================================================
 * 
 * Stack: Node.js, Express, MSSQL
 * Run:   node server.js
 * 
 * Endpoints:
 *   GET  /api/get-exam-model   ?email=student@example.com
 *   POST /api/submit-exam-model
 */

require('dotenv').config();

const path    = require('path');
const express = require('express');
const cors    = require('cors');
const helmet  = require('helmet');
const sql     = require('mssql');

// ==========================================================
//  1. DATABASE CONFIGURATION & CONNECTION POOL
// ==========================================================

const dbConfig = {
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server:   process.env.DB_SERVER,
  database: process.env.DB_NAME,
  port:     parseInt(process.env.DB_PORT, 10) || 1433,
  options: {
    encrypt:   true,               // Use TLS in production
    trustServerCertificate: false, // Validate server cert
    enableArithAbort: true,
    requestTimeout: 15000,         // 15s query timeout
  },
  pool: {
    max: 10,    // Max connections in pool
    min: 2,     // Min idle connections kept alive
    idleTimeoutMillis: 30000,
  },
};

// Singleton pool — created once, reused everywhere
let pool = null;

/**
 * Returns a connected pool instance.
 * Lazily creates the pool on first call so the app doesn't
 * crash at import-time if the DB is temporarily down.
 */
async function getPool() {
  if (!pool) {
    pool = await sql.connect(dbConfig);
  }
  return pool;
}

/**
 * Graceful shutdown — call this on process SIGTERM/SIGINT
 * to drain active connections cleanly.
 */
async function closePool() {
  if (pool) {
    await pool.close();
    pool = null;
  }
}

// ==========================================================
//  2. SERVICE LAYER (Business Logic & Database Queries)
// ==========================================================

/**
 * Fetch all model_ids the student has already completed.
 * Returns an array of integers (possibly empty).
 */
async function getCompletedModelIds(email) {
  const pool = await getPool();
  const request = pool.request();

  // Parameterized to prevent injection via email field
  request.input('email', sql.NVarChar(255), email);

  const result = await request.query(`
    SELECT model_id
    FROM   Student_History
    WHERE  email = @email
  `);

  return result.recordset.map((row) => row.model_id);
}

/**
 * Select ONE random model that the student has NOT yet taken.
 * Returns { model_id, model_name, ... } or null if all are done.
 */
async function getRandomUnusedModel(completedIds) {
  const pool = await getPool();
  const request = pool.request();

  if (completedIds.length === 0) {
    // No history — pick from all models
    const result = await request.query(`
      SELECT model_id, model_name, total_marks
      FROM   Exam_Models
      ORDER  BY NEWID()
      OFFSET 0 ROWS FETCH NEXT 1 ROWS ONLY
    `);
    return result.recordset[0] || null;
  }

  // Add each ID as a separate parameter: @id0, @id1, … to safely build NOT IN clause
  completedIds.forEach((id, i) => {
    request.input(`id${i}`, sql.Int, id);
  });

  const inClause = completedIds.map((_, i) => `@id${i}`).join(', ');

  const result = await request.query(`
    SELECT model_id, model_name, total_marks
    FROM   Exam_Models
    WHERE  model_id NOT IN (${inClause})
    ORDER  BY NEWID()
    OFFSET 0 ROWS FETCH NEXT 1 ROWS ONLY
  `);

  return result.recordset[0] || null;
}

/**
 * Fetch every question for the given model_id.
 * Returns the FULL recordset including correct_answer & explanation.
 * The controller is responsible for stripping sensitive fields.
 */
async function getQuestionsByModel(modelId) {
  const pool = await getPool();
  const request = pool.request();

  request.input('model_id', sql.Int, modelId);

  const result = await request.query(`
    SELECT question_number,
           section,
           topic,
           question_type,
           question_text,
           option_a,
           option_b,
           option_c,
           option_d,
           correct_answer,
           explanation,
           marks
    FROM   Questions
    WHERE  model_id = @model_id
    ORDER  BY question_number
  `);

  return result.recordset;
}

async function getModelById(modelId) {
  const pool = await getPool();
  const request = pool.request();

  request.input('model_id', sql.Int, modelId);

  const result = await request.query(`
    SELECT model_id, model_name, total_marks
    FROM   Exam_Models
    WHERE  model_id = @model_id
  `);

  return result.recordset[0] || null;
}

/**
 * Strips correct_answer & explanation from every question object.
 * Returns a new array — does NOT mutate the input.
 */
function sanitizeQuestions(questions) {
  return questions.map((q) => {
    // Destructure OUT the secrets, keep everything else
    const { correct_answer, explanation, ...safe } = q;
    return safe;
  });
}

/**
 * Grade a student's submission against the authoritative answers.
 *
 * @param {Array} questions     - Full question rows from DB
 * @param {Array} studentAnswers - [{ question_number, selected_answer }]
 * @returns {{ score: number, totalMarks: number, details: Array }}
 */
function gradeExam(questions, studentAnswers) {
  // Build O(1) lookup maps instead of using nested loops
  const questionMap = new Map();
  for (const q of questions) {
    questionMap.set(q.question_number, q);
  }

  const answerMap = new Map();
  for (const a of studentAnswers) {
    answerMap.set(a.question_number, a.selected_answer);
  }

  let score = 0;
  let totalMarks = 0;
  const details = [];

  for (const q of questions) {
    const selected = (answerMap.get(q.question_number) || '').trim().toLowerCase();
    const correct  = (q.correct_answer || '').trim().toLowerCase();
    const isCorrect = selected === correct;
    const earned = isCorrect ? q.marks : 0;

    score       += earned;
    totalMarks  += q.marks;

    details.push({
      question_number: q.question_number,
      question_text:   q.question_text,
      option_a:        q.option_a,
      option_b:        q.option_b,
      option_c:        q.option_c,
      option_d:        q.option_d,
      correct_answer:  q.correct_answer,
      explanation:     q.explanation,
      marks:           q.marks,
      selected_answer: answerMap.get(q.question_number) || null,
      is_correct:      isCorrect,
      earned:          earned,
    });
  }

  return { score, totalMarks, details };
}

/**
 * Persist that the student completed this model.
 * Uses MERGE (upsert) so duplicate submissions don't create
 * duplicate rows — idempotent.
 */
async function recordStudentHistory(email, modelId, score, submittedAnswers) {
  const pool = await getPool();
  const request = pool.request();

  request.input('email',            sql.NVarChar(255), email);
  request.input('model_id',         sql.Int,           modelId);
  request.input('score',            sql.Int,           score);
  request.input('submitted_answers', sql.NVarChar(sql.MAX), JSON.stringify(submittedAnswers || {}));
  request.input('completed_at',     sql.DateTime,      new Date());

  await request.query(`
    MERGE Student_History AS target
    USING (SELECT @email AS email, @model_id AS model_id) AS source
      ON target.email    = source.email
     AND target.model_id = source.model_id
    WHEN MATCHED THEN
      UPDATE SET score            = @score,
                 submitted_answers = @submitted_answers,
                 completed_at     = @completed_at
    WHEN NOT MATCHED THEN
      INSERT (email, model_id, score, submitted_answers, completed_at)
      VALUES (@email, @model_id, @score, @submitted_answers, @completed_at);
  `);
}

// ==========================================================
//  3. CONTROLLER LAYER (Request Handling & Validation)
// ==========================================================

// Consistent response envelope helpers
function success(res, data, statusCode = 200) {
  return res.status(statusCode).json({ success: true, data });
}

function fail(res, message, statusCode = 400) {
  return res.status(statusCode).json({ success: false, error: message });
}

/**
 * GET /api/get-exam-model
 * Query params: email (required)
 */
async function getExamModel(req, res, next) {
  try {
    // ── 1. Validate input ──────────────────────────────────
    const { email } = req.query;

    if (!email || !email.trim()) {
      return fail(res, 'Missing required query parameter: email', 400);
    }

    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!EMAIL_REGEX.test(email.trim())) {
      return fail(res, 'Invalid email format', 400);
    }

    const normalizedEmail = email.trim().toLowerCase();

    // ── 2. Find completed models ───────────────────────────
    const completedIds = await getCompletedModelIds(normalizedEmail);

    // ── 3. Pick a random unused model ──────────────────────
    const model = await getRandomUnusedModel(completedIds);

    if (!model) {
      // Student has completed every available model
      return success(res, {
        message: 'All available exam models have been completed.',
        model: null,
        questions: [],
      });
    }

    // ── 4. Fetch questions & strip secure fields ───────────
    const rawQuestions   = await getQuestionsByModel(model.model_id);
    const safeQuestions  = sanitizeQuestions(rawQuestions);

    // ── 5. Respond ─────────────────────────────────────────
    return success(res, {
      model: {
        model_id:   model.model_id,
        model_name: model.model_name,
        total_marks: model.total_marks,
      },
      questions: safeQuestions,
    });

  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/submit-exam-model
 * Body: { email, model_id, answers: [{ question_number, selected_answer }] }
 */
async function submitExamModel(req, res, next) {
  try {
    // ── 1. Validate input ──────────────────────────────────
    const { email, model_id, answers } = req.body;

    if (!email || typeof email !== 'string') {
      return fail(res, 'Missing or invalid field: email', 400);
    }
    const normalizedEmail = email.trim().toLowerCase();
    const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return fail(res, 'Invalid email format', 400);
    }

    if (!model_id || !Number.isInteger(model_id) || model_id <= 0) {
      return fail(res, 'Missing or invalid field: model_id (must be a positive integer)', 400);
    }

    let answerArray;
    if (Array.isArray(answers)) {
      answerArray = answers;
    } else if (answers && typeof answers === 'object') {
      answerArray = Object.entries(answers).map(([question_number, selected_answer]) => ({
        question_number: String(question_number),
        selected_answer: String(selected_answer || '').trim(),
      }));
    } else {
      return fail(res, 'Missing or empty field: answers (must be an array or object)', 400);
    }

    if (answerArray.length === 0) {
      return fail(res, 'Missing or empty field: answers (must contain at least one answer)', 400);
    }

    for (let i = 0; i < answerArray.length; i++) {
      const a = answerArray[i];
      if (!a.question_number || typeof a.question_number !== 'string') {
        return fail(res, `answers[${i}].question_number is missing or not a string`, 400);
      }
      if (!a.selected_answer || typeof a.selected_answer !== 'string') {
        return fail(res, `answers[${i}].selected_answer is missing or not a string`, 400);
      }
    }

    // ── 2. Fetch authoritative questions (includes secrets) ─
    const questions = await getQuestionsByModel(model_id);

    if (questions.length === 0) {
      return fail(res, `No questions found for model_id ${model_id}`, 404);
    }

    // ── 3. Grade the exam ──────────────────────────────────
    const { score, totalMarks, details } = gradeExam(questions, answers);

    // ── 4. Record completion in Student_History ────────────
    await recordStudentHistory(normalizedEmail, model_id, score, answers);

    const model = await getModelById(model_id);
    const modelName = model ? model.model_name : `Model ${model_id}`;

    // ── 5. Respond with score + full feedback ──────────────
    return success(res, {
      score,
      total: totalMarks,
      model_name: modelName,
      details: details.map((item) => ({
        question_number: item.question_number,
        question_text: item.question_text,
        option_a: item.option_a,
        option_b: item.option_b,
        option_c: item.option_c,
        option_d: item.option_d,
        correct_answer: item.correct_answer,
        explanation: item.explanation,
        marks_obtained: item.earned,
        total_marks: item.marks,
        your_answer: item.selected_answer,
        correct: item.is_correct,
      })),
    });

  } catch (err) {
    next(err);
  }
}

// ==========================================================
//  4. EXPRESS APP SETUP & ROUTES
// ==========================================================

const app = express();

// Security & parsing middleware
app.use(helmet());
app.use(cors({
  origin:      process.env.CORS_ORIGIN || '*',
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));

// Static UI routes
app.use(express.static(path.join(__dirname)));
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'main.html'));
});

// API Routes
app.get('/api/get-exam-model', getExamModel);
app.post('/api/submit-exam-model', submitExamModel);

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404 catch-all
app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Endpoint not found' });
});

// Global error handler (all unhandled errors land here)
app.use((err, _req, res, _next) => {
  console.error('[UNHANDLED ERROR]', err);

  const message =
    process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message || 'Unknown error';

  res.status(500).json({ success: false, error: message });
});

// ==========================================================
//  5. SERVER START & GRACEFUL SHUTDOWN
// ==========================================================

const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
  console.log(`🚀 Exam API running on http://localhost:${PORT}`);
  console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
});

async function shutdown(signal) {
  console.log(`\n${signal} received — shutting down gracefully…`);
  server.close();             // Stop accepting new connections
  await closePool();          // Drain DB pool
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));