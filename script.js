    /* ==============================================================
    *  APPLICATION STATE
    * ============================================================== */
    const App = {
        email: '',
        examData: null,
        answers: {},
        results: null,
        totalQuestions: 0,
    };

    // Flip to false when connecting to a real backend
    const USE_MOCK = false;

    function buildExamFromApi(data) {
        // للبيانات الحقيقية من API
        if (data.questions && Array.isArray(data.questions)) {
            return {
                model_name: data.model_name,
                total_marks: data.total_marks,
                questions: data.questions,
            };
        }
        // للبيانات الوهمية من MOCK_EXAM (بهيكل sections)
        if (data.sections) {
            const questions = [];
            Object.keys(data.sections).forEach((sectionKey) => {
                const section = data.sections[sectionKey];
                section.questions.forEach((q, idx) => {
                    questions.push({
                        question_number: `${sectionKey}${idx + 1}`,
                        section: sectionKey,
                        topic: section.subtitle || '',
                        question_type: q.options ? 'MCQ' : 'SHORT',
                        marks: q.marks,
                        question_text: q.text || q.question_text || '',
                        options: q.options || null,
                        correct_answer: q.correct_answer || '',
                        explanation: q.explanation || '',
                    });
                });
            });
            return {
                model_name: data.model_name,
                total_marks: data.total_marks,
                questions,
            };
        }
        return data;
    }


    /* ==============================================================
    *  MOCK DATA — allows standalone testing without a backend
    * ============================================================== */
    const MOCK_EXAM = {
        model_name: "Model 4",
        total_marks: 40,
        sections: {
            A: {
                title: "Multiple Choice Questions",
                subtitle: "Choose the correct option for each question",
                marks_per_question: 1,
                questions: [
                    { id:"a1", marks:1, text:"Which scheduling algorithm is inherently non-preemptive?",
                    options:{a:"Round Robin",b:"Shortest Job First",c:"SRTF",d:"Priority with preemption"} },
                    { id:"a2", marks:1, text:"What is the primary function of a page table in a paged memory system?",
                    options:{a:"Store page replacement algorithms",b:"Map virtual page numbers to physical frame numbers",c:"Manage disk I/O scheduling",d:"Handle inter-process communication"} },
                    { id:"a3", marks:1, text:"The Dining Philosophers problem illustrates which fundamental OS challenge(s)?",
                    options:{a:"Only deadlock",b:"Only starvation",c:"Both deadlock and starvation",d:"Neither deadlock nor starvation"} },
                    { id:"a4", marks:1, text:"Which Unix system call creates a new process?",
                    options:{a:"exec()",b:"fork()",c:"create()",d:"spawn()"} },
                    { id:"a5", marks:1, text:"The working set model is primarily used for:",
                    options:{a:"CPU scheduling optimization",b:"Disk scheduling optimization",c:"Frame allocation and thrashing prevention",d:"File system caching"} },
                    { id:"a6", marks:1, text:"A counting semaphore initialized to 5 allows how many processes in the critical section concurrently?",
                    options:{a:"Exactly 1",b:"At most 5",c:"All waiting processes",d:"Unlimited"} },
                    { id:"a7", marks:1, text:"Belady's Anomaly is associated with which page replacement algorithm?",
                    options:{a:"LRU",b:"Optimal",c:"FIFO",d:"LFU"} },
                    { id:"a8", marks:1, text:"Copy-On-Write is most beneficial during which system call?",
                    options:{a:"fork()",b:"exec()",c:"wait()",d:"exit()"} },
                    { id:"a9", marks:1, text:"In multilevel queue scheduling, processes are typically:",
                    options:{a:"Moved between queues based on CPU usage",b:"Permanently assigned to a queue at creation",c:"Scheduled only via Round Robin",d:"Executed in strict FIFO order"} },
                    { id:"a10", marks:1, text:"Thrashing occurs when a process:",
                    options:{a:"Spends more time paging than executing",b:"Has CPU utilization near 100%",c:"Has too few processes in the ready queue",d:"Has excess free memory"} }
                ]
            },
            B: {
                title: "Code Tracing",
                subtitle: "Analyze the code and provide the output or answer",
                marks_per_question: 5,
                questions: [
                    { id:"b1", marks:5,
                    text:"Consider the following C program using <code>fork()</code>. How many times is <code>\"Hello\"</code> printed? Explain the process tree.",
                    code:"#include <stdio.h>\n#include <unistd.h>\n\nint main() {\n    fork();\n    fork();\n    printf(\"Hello\\n\");\n    return 0;\n}" },
                    { id:"b2", marks:5,
                    text:"What is the output of the following program? How many total processes are created?",
                    code:"#include <stdio.h>\n#include <unistd.h>\n\nint main() {\n    int pid = fork();\n    if (pid == 0) {\n        fork();\n        printf(\"C\\n\");\n    } else {\n        printf(\"P\\n\");\n    }\n    return 0;\n}" }
                ]
            },
            C: {
                title: "Scheduling Problems",
                subtitle: "Solve the scheduling problem showing your work",
                marks_per_question: 10,
                questions: [
                    { id:"c1", marks:10,
                    text:"Apply <strong>Non-Preemptive SJF</strong> scheduling to the following processes. Draw the Gantt chart and calculate the average waiting time.",
                    table:{ headers:["Process","Arrival Time","Burst Time"], rows:[["P1","0","6"],["P2","1","2"],["P3","2","4"],["P4","3","1"]] } }
                ]
            },
            D: {
                title: "Memory Management",
                subtitle: "Solve the memory addressing problem",
                marks_per_question: 10,
                questions: [
                    { id:"d1", marks:10,
                    text:"A system uses paging with a <strong>4 KB page size</strong> and the following page table for a process:<br><br>Page Table: [Frame 3, Frame 7, &mdash;, Frame 1, &mdash;, Frame 5, &mdash;, Frame 2]<br><em>(&mdash; indicates the page is not in memory)</em><br><br>Calculate the <strong>physical address</strong> for each logical address, or indicate a page fault:<br>(a) 0x00001A3F &nbsp; (b) 0x0000500C &nbsp; (c) 0x0000B2FF" }
                ]
            }
        }
    };

    const MOCK_RESULTS = {
        score: 31, total: 40, model_name: "Model 4",
        details: [
            { id:"a1", question_text:"Which scheduling algorithm is inherently non-preemptive?", your_answer:"b", correct_answer:"b", correct:true, marks_obtained:1, total_marks:1, explanation:"Shortest Job First (SJF) in its basic form is non-preemptive — once a process starts, it runs to completion. Round Robin and SRTF are preemptive by design. Priority scheduling can be either, but 'Priority with preemption' is explicitly preemptive." },
            { id:"a2", question_text:"What is the primary function of a page table?", your_answer:"b", correct_answer:"b", correct:true, marks_obtained:1, total_marks:1, explanation:"The page table maps virtual page numbers (VPN) to physical frame numbers (PFN). It is the data structure the MMU consults on every memory reference for address translation." },
            { id:"a3", question_text:"The Dining Philosophers problem illustrates which challenge(s)?", your_answer:"a", correct_answer:"c", correct:false, marks_obtained:0, total_marks:1, explanation:"The Dining Philosophers problem demonstrates BOTH deadlock (all philosophers pick up their left fork simultaneously) AND starvation (a philosopher may never get both forks). Solutions must address both issues simultaneously." },
            { id:"a4", question_text:"Which Unix system call creates a new process?", your_answer:"b", correct_answer:"b", correct:true, marks_obtained:1, total_marks:1, explanation:"fork() creates a new process by duplicating the caller. The child is an exact copy. exec() replaces the current process image — it doesn't create a new process." },
            { id:"a5", question_text:"The working set model is primarily used for:", your_answer:"c", correct_answer:"c", correct:true, marks_obtained:1, total_marks:1, explanation:"Denning's working set model defines the set of pages a process actively uses. It determines frame allocation per process and detects/prevents thrashing by ensuring enough frames for each working set." },
            { id:"a6", question_text:"A counting semaphore initialized to 5 allows how many processes concurrently?", your_answer:"b", correct_answer:"b", correct:true, marks_obtained:1, total_marks:1, explanation:"A counting semaphore initialized to N allows at most N processes into the critical section concurrently. Each wait() decrements the counter; when it reaches 0, further processes block until a signal() increments it." },
            { id:"a7", question_text:"Belady's Anomaly is associated with which page replacement algorithm?", your_answer:"c", correct_answer:"c", correct:true, marks_obtained:1, total_marks:1, explanation:"Belady's Anomaly — where more frames lead to more page faults — is exhibited by FIFO. LRU and Optimal are stack algorithms and are provably immune to this anomaly." },
            { id:"a8", question_text:"Copy-On-Write is most beneficial during which system call?", your_answer:"a", correct_answer:"a", correct:true, marks_obtained:1, total_marks:1, explanation:"fork() duplicates the parent's address space. With COW, both share physical pages (marked read-only) until one writes — then a copy is made. This avoids copying everything when the child immediately calls exec()." },
            { id:"a9", question_text:"In multilevel queue scheduling, processes are typically:", your_answer:"b", correct_answer:"b", correct:true, marks_obtained:1, total_marks:1, explanation:"In basic multilevel queue scheduling, processes are permanently assigned to a queue at creation (based on type: foreground, background, batch). Multilevel feedback queues allow migration between queues." },
            { id:"a10", question_text:"Thrashing occurs when a process:", your_answer:"a", correct_answer:"a", correct:true, marks_obtained:1, total_marks:1, explanation:"Thrashing occurs when a process spends more time paging (swapping pages in/out) than executing useful instructions. This happens when the degree of multiprogramming is too high and processes lack enough frames for their working sets." },
            { id:"b1", question_text:"fork() code tracing — how many times is Hello printed?", your_answer:"4 times. The first fork creates 2 processes. Each calls fork again, creating 4 total. Each prints Hello once.", correct_answer:"4 times. After fork() #1: 2 processes. After fork() #2: both call fork(), yielding 4 processes. Each prints Hello. Process tree: P0 → {P0, P1} → {P0, P1, P2, P3}.", correct:false, marks_obtained:4, total_marks:5, explanation:"Your count is correct (4), but the process tree needs more detail. After fork() #1, BOTH parent AND child continue. At fork() #2, BOTH call fork() again, each spawning another child — 2^n = 4 for n=2 forks. Full tree: P0 spawns P1; then P0 spawns P2 and P1 spawns P3. All 4 reach printf." },
            { id:"b2", question_text:"What is the output? How many total processes?", your_answer:"P then C then C. 3 processes total.", correct_answer:"Output: P followed by C C (order of Cs may vary). Total: 3 processes (parent, child, grandchild from child's fork).", correct:true, marks_obtained:5, total_marks:5, explanation:"Correct! Parent: fork() → pid > 0 → prints 'P'. Child: pid == 0 → calls fork() again → grandchild. Both child and grandchild print 'C'. The parent does NOT call the second fork(). Total: 3 processes." },
            { id:"c1", question_text:"Non-Preemptive SJF: Gantt chart and average waiting time.", your_answer:"Gantt: P1(0-6), P4(6-7), P2(7-9), P3(9-13). Waiting: P1=0, P4=3, P2=6, P3=7. Avg = 16/4 = 4.0", correct_answer:"Gantt: P1(0-6), P4(6-7), P2(7-9), P3(9-13). Waiting: P1=0, P2=6, P3=7, P4=3. Avg = (0+6+7+3)/4 = 4.0", correct:true, marks_obtained:9, total_marks:10, explanation:"Your Gantt chart and average are correct. P1 runs first (only one at t=0, 0-6). At t=6: P2(burst=2), P3(burst=4), P4(burst=1) available → SJF picks P4 → 6-7. Then P2 → 7-9. Then P3 → 9-13. Avg waiting = 16/4 = 4.0. Minor deduction for incomplete work display." },
            { id:"d1", question_text:"Paging: calculate physical addresses.", your_answer:"(a) Page 0, offset 0x1A3F → Frame 3 → 0x4A3F. (b) Page 5, offset 0x00C → Frame 5 → 0x500C. (c) Page 11 not in table → page fault.", correct_answer:"(a) 0x1A3F: page=1, offset=0xA3F → Frame 7 → 0x7A3F. (b) 0x500C: page=5, offset=0x00C → Frame 5 → 0x500C. (c) 0xB2FF: page=11 → not in table → Page Fault.", correct:false, marks_obtained:6, total_marks:10, explanation:"Key error in (a): with 4KB pages (12-bit offset), 0x1A3F splits as page=0x1 (page 1), offset=0xA3F — NOT page 0. Page 1 → Frame 7, so physical = 0x7A3F. (b) was correct: page 5 → Frame 5 → 0x500C. (c) was correct: page 11 → page fault. The critical mistake was in decomposing the logical address: the lower 12 bits are always the offset." }
        ]
    };


    /* ==============================================================
    *  API LAYER — swap USE_MOCK to false for real backend
    *
    *  Expected backend contract:
    *  ─────────────────────────────────────────────────
    *  GET /api/get-exam-model?email=student@uni.edu
    *    → 200 { model_name, total_marks, sections:{...} }
    *    → 200 { completed: true }   (all 10 models taken)
    *    → 4xx { message: "..." }
    *
    *  POST /api/submit-exam-model
    *    Body: { email, model_name, answers:{ a1:"b", b1:"...", ... } }
    *    → 200 { score, total, model_name, details:[{...}] }
    *    → 4xx { message: "..." }
    * ==============================================================
    */
    async function fetchExam(email) {
        if (USE_MOCK) {
            await delay(700);
            return { completed: false, data: buildExamFromApi(MOCK_EXAM) };
        }
        try {
            const res = await fetch(`https://os-8z82.onrender.com/api/get-exam-model?email=${encodeURIComponent(email)}`);
            const payload = await res.json().catch(() => null);

            if (!res.ok || !payload) {
                throw new Error('Failed to fetch exam');
            }

            if (!payload.success) {
                throw new Error(payload.error || 'Failed to fetch exam');
            }

            // Check if all models completed (no model available)
            if (!payload.data.model_name || payload.data.completed) {
                return { 
                    completed: true,
                    data: { totalModelsInSystem: payload.data.totalModelsInSystem || 10 }
                };
            }

            return { completed: false, data: buildExamFromApi(payload.data) };
        } catch (e) {
            showToast('Network error — please check your connection.', 'error');
            throw e;
        }
    }

    async function submitExam(payload) {
        if (USE_MOCK) {
            await delay(1100);
            // Simulate partial student answers for unanswered MCQs
            const fill = { a1:'b',a2:'b',a3:'a',a4:'b',a5:'c',a6:'b',a7:'c',a8:'a',a9:'b',a10:'a' };
            Object.keys(fill).forEach(k => { if (!payload.answers[k]) payload.answers[k] = fill[k]; });
            payload.answers.b1 = "4 times. The first fork creates 2 processes. Each calls fork again, creating 4 total. Each prints Hello once.";
            payload.answers.b2 = "P then C then C. 3 processes total.";
            payload.answers.c1 = "Gantt: P1(0-6), P4(6-7), P2(7-9), P3(9-13). Waiting: P1=0, P4=3, P2=6, P3=7. Avg = 16/4 = 4.0";
            payload.answers.d1 = "(a) Page 0, offset 0x1A3F → Frame 3 → 0x4A3F. (b) Page 5, offset 0x00C → Frame 5 → 0x500C. (c) Page 11 not in table → page fault.";
            return MOCK_RESULTS;
        }
        try {
            const res = await fetch('https://os-8z82.onrender.com/api/submit-exam-model', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            const json = await res.json().catch(() => null);
            if (!res.ok || !json || !json.success) {
                throw new Error((json && json.error) || 'Submission failed');
            }
            return json.data;
        } catch (e) {
            showToast('Submission failed — please try again.', 'error');
            throw e;
        }
    }


    /* ==============================================================
    *  VIEW MANAGEMENT
    * ============================================================== */
    function showView(viewId) {
        document.querySelectorAll('.view').forEach(v => {
            v.classList.remove('visible');
            setTimeout(() => v.classList.remove('active'), 350);
        });
        setTimeout(() => {
            const t = document.getElementById(viewId);
            t.classList.add('active');
            void t.offsetHeight; // force reflow
            t.classList.add('visible');
            window.scrollTo({ top: 0, behavior: 'instant' });
        }, 180);
    }


    /* ==============================================================
    *  LOGIN LOGIC
    * ============================================================== */
    async function handleStartExam() {
        const inp = document.getElementById('email-input');
        const email = inp.value.trim();
        const btn = document.getElementById('start-btn');
        const done = document.getElementById('completion-msg');

        if (!email) { showToast('Please enter your email address.', 'error'); inp.focus(); return; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showToast('Please enter a valid email.', 'error'); inp.focus(); return; }

        btn.disabled = true;
        document.getElementById('start-btn-text').innerHTML = '<span class="spinner"></span> Loading...';

        try {
            const result = await fetchExam(email);
            if (result.completed) {
                const totalModels = result.data?.totalModelsInSystem || 10;
                done.innerHTML = `
                    <div class="completion-icon"><i class="fas fa-trophy"></i></div>
                    <p class="text-sm font-semibold" style="color:var(--success)">
                        You have completed all available models!
                    </p>
                    <p class="text-xs mt-1" style="color:var(--text-muted)">
                        Outstanding work &mdash; you've attempted all ${totalModels} exam models.
                    </p>
                `;
                done.classList.remove('hidden');
                done.classList.add('visible');
                btn.disabled = false;
                document.getElementById('start-btn-text').textContent = 'Start Exam';
                return;
            }

            if (!result.data || !result.data.questions || result.data.questions.length === 0) {
                showToast('⚠️ No exam questions found. Please try again or contact support.', 'error');
                console.error('Exam data received:', result.data);
                btn.disabled = false;
                document.getElementById('start-btn-text').textContent = 'Start Exam';
                return;
            }

            App.email = email;
            App.examData = result.data;
            App.answers = {};
            App.totalQuestions = 0;
            done.classList.add('hidden');
            done.classList.remove('visible');
            renderExam(App.examData);
            showView('exam-view');
        } catch (e) {
            console.error('Error loading exam:', e);
            showToast('Failed to load exam. Please check your connection.', 'error');
        }
        finally {
            btn.disabled = false;
            document.getElementById('start-btn-text').textContent = 'Start Exam';
        }
    }


    /* ==============================================================
    *  EXAM RENDERING
    * ============================================================== */
    const SECTION_ICONS = { A:'fa-circle-check', B:'fa-code', C:'fa-clock-rotate-left', D:'fa-memory' };

    function renderExam(exam) {
        const box = document.getElementById('exam-content');
        if (!box) return;

        if (!exam || !exam.questions || exam.questions.length === 0) {
            box.innerHTML = '<div style="text-align:center;color:var(--error);padding:2rem">لم يتم العثور على أسئلة الامتحان</div>';
            return;
        }

        box.innerHTML = '';
        App.totalQuestions = 0;

        document.getElementById('exam-model-name').textContent = exam.model_name;
        document.getElementById('exam-total-marks').textContent = `${exam.total_marks} Marks`;

        const sectionsOrder = ['A', 'B', 'C', 'D'];
        const sectionMeta = {
            A: { title: 'Multiple Choice Questions (MCQ)', subtitle: 'Core OS Concepts & OSTEP Fundamentals' },
            B: { title: 'Code Tracing & Analysis', subtitle: 'Process API, Fork, Exec & Address Space Isolation' },
            C: { title: 'CPU Scheduling Algorithms', subtitle: 'MLFQ Execution Mappings & Gantt Charts' },
            D: { title: 'Memory Management & Addressing', subtitle: 'Segmentation & Paging Translation Calculations' },
        };

        sectionsOrder.forEach((sectionKey) => {
            const sectQuestions = exam.questions.filter((q) => q.section === sectionKey);
            if (sectQuestions.length === 0) return;

            const sectionHeader = document.createElement('div');
            sectionHeader.className = `section-header section-${sectionKey.toLowerCase()}`;
            const iconClass = SECTION_ICONS[sectionKey] || 'fa-question-circle';

            sectionHeader.innerHTML = `
                <div class="section-icon"><i class="fa-solid ${iconClass}"></i></div>
                <div>
                    <h2 style="font-size: 1.1rem; font-weight: 600;">Section ${sectionKey}: ${esc(sectionMeta[sectionKey].title)}</h2>
                    <p style="font-size: 0.82rem; color: var(--text-secondary); margin-top: 2px;">${esc(sectionMeta[sectionKey].subtitle)}</p>
                </div>
            `;
            box.appendChild(sectionHeader);

            sectQuestions.forEach((q) => {
                App.totalQuestions += 1;
                const card = document.createElement('div');
                card.className = 'question-card';

                const qKey = String(q.question_number);
                let cardBodyHTML = `
                    <div>
                        <span class="q-number">Q${App.totalQuestions}</span>
                        <span class="q-marks">${q.marks} Mark${q.marks > 1 ? 's' : ''}</span>
                        <p class="question-text" style="font-size: 0.95rem; line-height: 1.6; margin: 10px 0 14px 0;">${esc(q.question_text)}</p>
                    </div>
                `;

                if (q.question_type === 'MCQ' && q.options) {
                    let optionsHTML = '<div class="options-container">';
                    const opts = typeof q.options === 'string' ? JSON.parse(q.options) : q.options;
                    Object.keys(opts).forEach((key) => {
                        const optionText = opts[key];
                        const isChecked = App.answers[qKey] === key ? 'checked' : '';
                        optionsHTML += `
                            <label class="option-label">
                                <input type="radio" name="radio-${qKey}" value="${key}" ${isChecked} onchange="setAnswer('${qKey}', this.value)">
                                <div class="option-indicator"></div>
                                <span class="option-key">${key.toUpperCase()}</span>
                                <span class="option-text">${esc(optionText)}</span>
                            </label>
                        `;
                    });
                    optionsHTML += '</div>';
                    cardBodyHTML += optionsHTML;
                } else {
                    const savedValue = App.answers[qKey] || '';
                    cardBodyHTML += `
                        <div class="mt-4">
                            <label class="text-xs font-semibold block mb-2" style="color:var(--text-secondary)">Your Answer</label>
                            <textarea class="answer-textarea" placeholder="Type your full steps and final answer here..." oninput="setAnswer('${qKey}', this.value)">${esc(savedValue)}</textarea>
                        </div>
                    `;
                }

                card.innerHTML = cardBodyHTML;
                box.appendChild(card);
            });
        });

        updateProgress();
    }

    function renderTable(t) {
        let h = `<div class="overflow-x-auto mt-3"><table class="data-table"><thead><tr>`;
        t.headers.forEach((hd) => { h += `<th>${hd}</th>`; });
        h += `</tr></thead><tbody>`;
        t.rows.forEach(row => {
            h += `<tr>`;
            row.forEach(cell => { h += `<td>${cell}</td>`; });
            h += `</tr>`;
        });
        h += `</tbody></table></div>`;
        return h;
    }


    /* ==============================================================
    *  ANSWER TRACKING & PROGRESS
    * ============================================================== */
    function setAnswer(qKey, val) {
        if (val && String(val).trim()) {
            App.answers[String(qKey)] = val;
        } else {
            delete App.answers[String(qKey)];
        }
        updateProgress();
    }

    function updateProgress() {
        const n = Object.keys(App.answers).length;
        const t = App.totalQuestions;
        document.getElementById('answered-count').textContent = `${n} / ${t} answered`;
        document.getElementById('exam-progress').style.width = (t > 0 ? (n / t) * 100 : 0) + '%';
    }


    /* ==============================================================
    *  EXAM SUBMISSION
    * ============================================================== */
    async function handleSubmitExam() {
        const unanswered = App.totalQuestions - Object.keys(App.answers).length;
        if (unanswered > 0) {
            showConfirm(
                'Unanswered Questions',
                `You have ${unanswered} unanswered question${unanswered>1?'s':''}. Submit anyway?`,
                doSubmit
            );
        } else {
            doSubmit();
        }
    }

    async function doSubmit() {
        const btn = document.getElementById('submit-btn');
        btn.disabled = true;
        document.getElementById('submit-btn-text').innerHTML = '<span class="spinner"></span> Submitting...';

        const payload = {
            email: App.email,
            model_name: App.examData.model_name,
            answers: { ...App.answers }
        };

        try {
            const results = await submitExam(payload);
            App.results = results;
            renderResults(results);
            showView('results-view');
        } catch (_) { /* handled */ }
        finally {
            btn.disabled = false;
            document.getElementById('submit-btn-text').innerHTML = '<i class="fas fa-paper-plane"></i> Submit Exam';
        }
    }


    /* ==============================================================
    *  RESULTS RENDERING
    * ============================================================== */
    function renderResults(r) {
        const box = document.getElementById('results-content');
        const pct = Math.round((r.score / r.total) * 100);
        const C = 2 * Math.PI * 86; // circumference, r=86 in 200×200 viewBox
        const offset = C - (C * pct / 100);

        let cls = 'poor', clr = 'var(--error)', msg = 'Needs Improvement';
        if (pct >= 80) { cls = 'good'; clr = 'var(--success)'; msg = 'Excellent Work'; }
        else if (pct >= 50) { cls = 'average'; clr = 'var(--warning)'; msg = 'Good Effort'; }

        const correctN = r.details.filter(d => d.correct).length;

        let h = `
        <div class="text-center mb-10">
            <div class="score-circle-container mb-6">
                <svg viewBox="0 0 200 200" width="100%" height="100%">
                    <circle class="score-track" cx="100" cy="100" r="86"/>
                    <circle class="score-fill ${cls}" cx="100" cy="100" r="86"
                            stroke-dasharray="${C}" stroke-dashoffset="${C}" id="score-ring"/>
                </svg>
                <div class="score-text">
                    <div class="score-number" style="color:${clr}" id="score-value">0</div>
                    <div class="score-label">/ ${r.total} Marks</div>
                </div>
            </div>
            <p class="text-lg font-semibold" style="color:${clr}">${msg}</p>
            <p class="text-sm mt-1" style="color:var(--text-secondary)">${r.model_name} &mdash; ${correctN} of ${r.details.length} questions fully correct</p>
        </div>

        <div class="mb-8">
            <h2 class="text-lg font-semibold mb-1 flex items-center gap-2" style="color:var(--text-primary)">
                <i class="fas fa-clipboard-list" style="color:var(--accent)"></i> Detailed Review
            </h2>
            <p class="text-xs mb-5" style="color:var(--text-muted)">Click any question to expand the explanation</p>`;

        r.details.forEach((d, i) => {
            const ok = d.correct;
            const short = d.question_text.length > 75 ? d.question_text.substring(0, 75) + '...' : d.question_text;
            h += `
            <div class="result-card ${ok?'correct':'incorrect'}" id="rc-${i}">
                <div class="result-card-header" onclick="toggleCard(${i})" role="button" tabindex="0"
                    aria-expanded="false" aria-label="Question ${i+1}: ${ok?'Correct':'Incorrect'}">
                    <div class="result-badge ${ok?'correct':'incorrect'}">
                        <i class="fas ${ok?'fa-check':'fa-xmark'}"></i>
                    </div>
                    <div class="flex-1 min-w-0">
                        <p class="text-sm font-medium truncate" style="color:var(--text-primary)">Q${i+1}: ${esc(short)}</p>
                        <p class="text-xs mt-0.5" style="color:var(--text-muted)">${ok?'Correct':'Incorrect'} &mdash; ${d.marks_obtained}/${d.total_marks}</p>
                    </div>
                    <i class="fas fa-chevron-down chevron"></i>
                </div>
                <div class="result-card-body">
                    <div class="answer-row ${ok?'your-correct':'your-incorrect'}">
                        <span class="font-mono text-xs font-semibold flex-shrink-0" style="color:${ok?'var(--success)':'var(--error)'};min-width:95px">Your Answer:</span>
                        <span class="text-sm" style="color:var(--text-primary);word-break:break-word">${esc(String(d.your_answer))}</span>
                    </div>
                    <div class="answer-row model-ans">
                        <span class="font-mono text-xs font-semibold flex-shrink-0" style="color:var(--accent);min-width:95px">Correct Answer:</span>
                        <span class="text-sm" style="color:var(--text-primary);word-break:break-word">${esc(String(d.correct_answer))}</span>
                    </div>
                    <div class="explanation-box">
                        <strong><i class="fas fa-lightbulb" style="margin-right:4px"></i> Explanation:</strong><br>${d.explanation}
                    </div>
                </div>
            </div>`;
        });

        h += `</div>
        <div class="text-center pb-8">
            <button class="btn-secondary" onclick="handleTryAnother()">
                <i class="fas fa-rotate-right"></i> Try Another Model
            </button>
        </div>`;

        box.innerHTML = h;

        // Animate score ring + counter after DOM paint
        requestAnimationFrame(() => {
            setTimeout(() => {
                const ring = document.getElementById('score-ring');
                if (ring) ring.style.strokeDashoffset = offset;
                animateCounter('score-value', 0, r.score, 1200);
            }, 300);
        });

        // Auto-expand incorrect answers after a beat
        setTimeout(() => {
            r.details.forEach((d, i) => { if (!d.correct) toggleCard(i); });
        }, 700);
    }

    function toggleCard(i) {
        const card = document.getElementById(`rc-${i}`);
        if (!card) return;
        card.classList.toggle('expanded');
        const hdr = card.querySelector('.result-card-header');
        if (hdr) hdr.setAttribute('aria-expanded', card.classList.contains('expanded'));
    }

    function handleTryAnother() {
        App.email = '';
        App.examData = null;
        App.answers = {};
        App.results = null;
        document.getElementById('email-input').value = '';
        document.getElementById('completion-msg').classList.add('hidden');
        showView('login-view');
        setTimeout(() => document.getElementById('email-input').focus(), 400);
    }


    /* ==============================================================
    *  UI HELPERS
    * ============================================================== */
    function showToast(message, type) {
        const c = document.getElementById('toast-container');
        const icons = { success:'fa-check-circle', error:'fa-exclamation-circle', info:'fa-info-circle' };
        const t = document.createElement('div');
        t.className = `toast toast-${type||'info'}`;
        t.innerHTML = `<i class="fas ${icons[type]||icons.info}"></i><span>${message}</span>`;
        c.appendChild(t);
        requestAnimationFrame(() => t.classList.add('show'));
        setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3500);
    }

    function showConfirm(title, message, onConfirm) {
        const m = document.getElementById('confirm-modal');
        document.getElementById('modal-title').textContent = title;
        document.getElementById('modal-message').textContent = message;
        document.getElementById('modal-confirm').onclick = () => { m.classList.remove('active'); onConfirm(); };
        document.getElementById('modal-cancel').onclick = () => m.classList.remove('active');
        m.classList.add('active');
    }

    function animateCounter(id, start, end, dur) {
        const el = document.getElementById(id);
        if (!el) return;
        const t0 = performance.now();
        (function tick(now) {
            const p = Math.min((now - t0) / dur, 1);
            const ease = 1 - Math.pow(1 - p, 3);
            el.textContent = Math.round(start + (end - start) * ease);
            if (p < 1) requestAnimationFrame(tick);
        })(t0);
    }

    function esc(s) {
        const d = document.createElement('div');
        d.textContent = s;
        return d.innerHTML;
    }

    function delay(ms) { return new Promise(r => setTimeout(r, ms)); }


    /* ==============================================================
    *  EVENT LISTENERS & INIT
    * ============================================================== */
    document.addEventListener('DOMContentLoaded', () => {
        // Reveal login view
        const lv = document.getElementById('login-view');
        lv.classList.add('active');
        requestAnimationFrame(() => lv.classList.add('visible'));

        document.getElementById('start-btn').addEventListener('click', handleStartExam);
        document.getElementById('email-input').addEventListener('keydown', e => { if (e.key === 'Enter') handleStartExam(); });
        document.getElementById('submit-btn').addEventListener('click', handleSubmitExam);

        // Keyboard a11y for result cards
        document.addEventListener('keydown', e => {
            if (e.key === 'Enter' && e.target.classList.contains('result-card-header')) e.target.click();
        });

        document.getElementById('email-input').focus();
    });