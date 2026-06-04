require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 10,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL client error', err);
});

function sanitizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function extractModelId(modelName) {
  if (typeof modelName !== 'string') return null;
  const match = modelName.match(/(\d+)(?!.*\d)/);
  return match ? Number(match[1]) : null;
}

function normalizeAnswer(answer) {
  return typeof answer === 'string' ? answer.trim().toLowerCase() : '';
}

function sanitizeQuestionRow(row) {
  return {
    question_number: row.question_number,
    section: row.section,
    topic: row.topic,
    question_type: row.question_type,
    marks: row.marks,
    question_text: row.question_text,
    options: row.options,
  };
}

async function ensureUserExists(email) {
  await pool.query(
    `INSERT INTO users (email)
     VALUES ($1)
     ON CONFLICT (email) DO NOTHING`,
    [email]
  );
}

async function getRandomUnusedModel(email) {
  const result = await pool.query(
    `SELECT em.model_id, em.model_name, em.total_marks
     FROM exam_models em
     WHERE NOT EXISTS (
       SELECT 1 FROM student_history sh
       WHERE sh.email = $1
         AND sh.model_id = em.model_id
     )
     ORDER BY random()
     LIMIT 1`,
    [email]
  );

  return result.rows[0] || null;
}

async function getQuestionsByModelId(modelId) {
  const result = await pool.query(
    `SELECT question_number,
            section,
            topic,
            question_type,
            marks,
            question_text,
            options,
            correct_answer,
            explanation
     FROM questions
     WHERE model_id = $1
     ORDER BY question_number`,
    [modelId]
  );

  return result.rows;
}

async function getExamModelById(modelId) {
  const result = await pool.query(
    `SELECT model_id, model_name, total_marks
     FROM exam_models
     WHERE model_id = $1`,
    [modelId]
  );

  return result.rows[0] || null;
}

async function recordStudentHistory(email, modelId, score, submittedAnswers) {
  await pool.query(
    `INSERT INTO student_history (email, model_id, score, submitted_answers)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (email, model_id) DO UPDATE
     SET score = EXCLUDED.score,
         submitted_answers = EXCLUDED.submitted_answers,
         completed_at = NOW()`,
    [email, modelId, score, JSON.stringify(submittedAnswers)]
  );
}

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.use(express.static(path.join(__dirname)));
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'main.html'));
});

app.get('/api/get-exam-model', async (req, res) => {
  try {
    const rawEmail = req.query.email;
    if (!rawEmail || typeof rawEmail !== 'string') {
      return res.status(400).json({ success: false, error: 'Missing required query parameter: email' });
    }

    const email = sanitizeEmail(rawEmail);
    if (!email) {
      return res.status(400).json({ success: false, error: 'Invalid email format' });
    }

    await ensureUserExists(email);

    const model = await getRandomUnusedModel(email);
    if (!model) {
      const totalModelsResult = await pool.query('SELECT COUNT(*) as count FROM exam_models');
      const totalModels = totalModelsResult.rows[0]?.count || 10;
      
      return res.status(200).json({
        success: true,
        data: {
          model_name: null,
          total_marks: 0,
          questions: [],
          completed: true,
          message: 'All available models have been completed.',
          totalModelsInSystem: totalModels,
        },
      });
    }

    const questionRows = await getQuestionsByModelId(model.model_id);
    if (questionRows.length === 0) {
      console.error(`No questions found for model_id ${model.model_id}`);
      return res.status(500).json({
        success: false,
        error: `No questions found for model ${model.model_name}. Database may not be seeded.`,
      });
    }
    const questions = questionRows.map(sanitizeQuestionRow);

    return res.status(200).json({
      success: true,
      data: {
        model_name: model.model_name,
        total_marks: model.total_marks,
        questions,
      },
    });
  } catch (error) {
    console.error('GET /api/get-exam-model error:', error);
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

app.post('/api/submit-exam-model', async (req, res) => {
  try {
    const { email: rawEmail, model_name, answers } = req.body;

    if (!rawEmail || typeof rawEmail !== 'string') {
      return res.status(400).json({ success: false, error: 'Missing or invalid field: email' });
    }
    if (!model_name || typeof model_name !== 'string') {
      return res.status(400).json({ success: false, error: 'Missing or invalid field: model_name' });
    }
    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
      return res.status(400).json({ success: false, error: 'Missing or invalid field: answers (must be an object)' });
    }

    const email = sanitizeEmail(rawEmail);
    if (!email) {
      return res.status(400).json({ success: false, error: 'Invalid email format' });
    }

    const modelId = extractModelId(model_name);
    if (!modelId || Number.isNaN(modelId)) {
      return res.status(400).json({ success: false, error: 'Unable to extract model_id from model_name' });
    }

    const model = await getExamModelById(modelId);
    if (!model) {
      return res.status(400).json({ success: false, error: `Unknown model_id ${modelId}` });
    }

    const questionRows = await getQuestionsByModelId(modelId);
    if (questionRows.length === 0) {
      return res.status(404).json({ success: false, error: `No questions found for model_id ${modelId}` });
    }

    let score = 0;
    let total = 0;
    const details = questionRows.map((question) => {
      const submittedValue = answers[String(question.question_number)];
      const yourAnswer = typeof submittedValue === 'string' ? submittedValue.trim() : null;
      const normalizedSubmitted = normalizeAnswer(yourAnswer);
      const normalizedCorrect = normalizeAnswer(question.correct_answer);

      const isCorrect = question.question_type === 'MCQ'
        ? normalizedSubmitted !== '' && normalizedSubmitted === normalizedCorrect
        : normalizedSubmitted !== '' && normalizedSubmitted === normalizedCorrect;

      const marksObtained = isCorrect ? question.marks : 0;
      score += marksObtained;
      total += question.marks;

      return {
        question_number: question.question_number,
        question_text: question.question_text,
        your_answer: yourAnswer,
        correct_answer: question.correct_answer,
        correct: isCorrect,
        marks_obtained: marksObtained,
        total_marks: question.marks,
        explanation: question.explanation,
      };
    });

    await ensureUserExists(email);
    await recordStudentHistory(email, modelId, score, answers);

    return res.status(200).json({
      success: true,
      data: {
        score,
        total,
        model_name: model.model_name,
        details,
      },
    });
  } catch (error) {
    console.error('POST /api/submit-exam-model error:', error);
    return res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Endpoint not found' });
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

// دالة لتغذية قاعدة البيانات تلقائياً عند أول تشغيل للسيرفر أونلاين
async function autoSeed() {
  try {
    const fs = require('fs');
    const path = require('path');
    const jsonPath = path.join(__dirname, 'BCS210_OS_Models_1_to_3.json');
    
    if (!fs.existsSync(jsonPath)) return;

    // التأكد إذا كانت الأسئلة مرفوعة مسبقاً لمنع التكرار
    const checkQuestions = await pool.query('SELECT 1 FROM questions LIMIT 1');
    if (checkQuestions.rows.length > 0) {
      console.log("ℹ️ Database already seeded.");
      return;
    }

    const models = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    console.log("⏳ Auto-seeding database via Render...");

    for (const model of models) {
      await pool.query(
        `INSERT INTO exam_models (model_id, model_name, total_marks) 
         VALUES ($1, $2, $3) ON CONFLICT (model_id) DO NOTHING`,
        [model.model_number, `OS Full Exam - Model ${model.model_number}`, model.total_marks]
      );

      for (const q of model.questions) {
        await pool.query(
          `INSERT INTO questions (model_id, question_number, section, topic, question_type, marks, question_text, options, correct_answer, explanation)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (model_id, question_number) DO NOTHING`,
          [model.model_number, q.question_number, q.section, q.topic, q.question_type, q.marks, q.question_text, q.options ? JSON.stringify(q.options) : null, q.correct_answer, q.explanation]
        );
      }
    }
    console.log("🎉 Auto-seeding completed successfully!");
  } catch (err) {
    console.error("❌ Auto-seeding error:", err.message);
  }
}

// تشغيل الدالة تلقائياً قبل قيام السيرفر
autoSeed();

const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, () => {
  console.log(`🚀 Server listening on http://localhost:${PORT}`);
});

async function shutdown(signal) {
  console.log(`\n${signal} received. Shutting down gracefully...`);
  server.close();
  await pool.end();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
