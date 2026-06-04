require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_61nMjGaDEdcR@ep-plain-dust-a2v6fabc.eu-central-1.aws.neon.tech/neondb?sslmode=require',
  ssl: { rejectUnauthorized: false }
});

async function runSeeder() {
  try {
    // تحديد مسار ملف الـ JSON الحالي
    const jsonFileName = 'BCS210_OS_Models_1_to_3.json';
    const jsonPath = path.join(__dirname, jsonFileName);

    if (!fs.existsSync(jsonPath)) {
      console.log(`⚠️ File not found at: ${jsonPath}. Skipping seeding.`);
      process.exit(0);
    }

    const models = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    console.log(`⏳ [Seeder] Found ${models.length} exam models. Starting DB injection...`);

    for (const model of models) {
      const modelId = parseInt(model.model_number, 10);
      if (isNaN(modelId)) continue;

      // 1. حقن الموديل
      await pool.query(
        `INSERT INTO exam_models (model_id, model_name, total_marks) 
         VALUES ($1, $2, $3) 
         ON CONFLICT (model_id) DO UPDATE SET total_marks = EXCLUDED.total_marks`,
        [modelId, `OS Full Exam - Model ${modelId}`, model.total_marks || 40]
      );

      // 2. حقن الأسئلة
      for (const q of model.questions) {
        // استخراج الرقم فقط من الـ question_number (مثلاً "A1" تبقى 1)
        const qNum = parseInt(String(q.question_number).replace(/\D/g, ''), 10);
        if (isNaN(qNum)) continue;

        // تعقيم نوع السؤال ليتوافق مع الـ CHECK Constraint ('MCQ' أو 'Analytical')
        let qType = 'Analytical';
        if (q.question_type && q.question_type.trim().toUpperCase() === 'MCQ') {
          qType = 'MCQ';
        }

        // تعقيم القسم ليطابق حقل الـ section في الداتا بيز (حرف واحد كابتل)
        const sectionClean = q.section ? q.section.trim().toUpperCase() : 'A';

        await pool.query(
          `INSERT INTO questions (model_id, question_number, section, topic, question_type, marks, question_text, options, correct_answer, explanation) 
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT (model_id, question_number) DO UPDATE SET
             question_text = EXCLUDED.question_text,
             options = EXCLUDED.options,
             correct_answer = EXCLUDED.correct_answer,
             explanation = EXCLUDED.explanation`,
          [
            modelId,
            qNum,
            sectionClean,
            q.topic || 'General OS',
            qType,
            parseInt(q.marks, 10) || 1,
            q.question_text,
            q.options ? JSON.stringify(q.options) : null,
            q.correct_answer || 'Pending',
            q.explanation || null
          ]
        );
      }
      console.log(`✅ [Seeder] Model ${modelId} successfully synced with Neon.`);
    }

    console.log("🎉 [Seeder] Database is fully loaded and automated!");
    process.exit(0);
  } catch (err) {
    console.error("❌ [Seeder] Error during migration:", err.message);
    process.exit(1);
  }
}

runSeeder();
