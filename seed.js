require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
  connectionString: 'postgresql://neondb_owner:npg_61nMjGaDEdcR@ep-plain-dust-a2v6fabc.eu-central-1.aws.neon.tech/neondb?sslmode=require',
  ssl: { rejectUnauthorized: false }
});

async function seedDatabase() {
  try {
    const jsonPath = path.join(__dirname, 'BCS210_OS_Models_1_to_3.json');
    
    // التأكد من وجود الملف أولاً
    if (!fs.existsSync(jsonPath)) {
        console.error(`❌ خطأ: لم يتم العثور على ملف الأسئلة في المسار: ${jsonPath}`);
        console.error(`تأكد من وجود الملف بنفس الاسم بالظبط جوه فولدر pj`);
        return;
    }

    const rawData = fs.readFileSync(jsonPath, 'utf8');
    const models = JSON.parse(rawData);

    console.log("⏳ جاري تنظيف وحقن نماذج الامتحانات والأسئلة في Neon...");

    for (const model of models) {
      await pool.query(
        `INSERT INTO exam_models (model_id, model_name, total_marks) 
         VALUES ($1, $2, $3) 
         ON CONFLICT (model_id) DO NOTHING`,
        [model.model_number, `OS Full Exam - Model ${model.model_number}`, model.total_marks]
      );

      for (const q of model.questions) {
        const qNum = parseInt(q.question_number.replace(/\D/g, ''), 10);

        await pool.query(
          `INSERT INTO questions (model_id, question_number, section, topic, question_type, marks, question_text, options, correct_answer, explanation) 
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT (model_id, question_number) DO NOTHING`,
          [
            model.model_number,
            qNum,
            q.section,
            q.topic,
            q.question_type,
            q.marks,
            q.question_text,
            q.options ? JSON.stringify(q.options) : null,
            q.correct_answer,
            q.explanation
          ]
        );
      }
      console.log(`✅ تم حقن النموذج رقم ${model.model_number} بنجاح!`);
    }

    console.log("🎉 قاعدة البيانات ممتلئة وجاهزة تماماً للعمل أونلاين!");
  } catch (err) {
    console.error("❌ خطأ غير متوقع أثناء حقن البيانات:", err.message);
    console.error(err);
  } finally {
    await pool.end();
  }
}

seedDatabase();