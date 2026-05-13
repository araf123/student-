require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const { initDB, run, get, all } = require('./database');
const { parseICS } = require('./ics-parser');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const upload = multer({ storage: multer.memoryStorage() });

// ─── ICS IMPORT ────────────────────────────────────────────────
app.post('/api/import-ics', upload.single('icsFile'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
    const parsed = parseICS(req.file.buffer.toString('utf-8'));

    let student = get('SELECT * FROM students WHERE name = ?', [parsed.studentName]);
    if (!student) {
      run('INSERT INTO students (name, next_session_date) VALUES (?, ?)', [parsed.studentName, parsed.nextSessionDate]);
      student = get('SELECT * FROM students WHERE name = ?', [parsed.studentName]);
    } else {
      run('UPDATE students SET next_session_date = ?, updated_at = datetime("now") WHERE id = ?', [parsed.nextSessionDate, student.id]);
    }

    if (parsed.routineItems.length > 0) {
      let routine = get('SELECT * FROM routines WHERE student_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1', [student.id]);
      
      if (!routine) {
        // Create new routine
        run('INSERT INTO routines (student_id, start_date, end_date) VALUES (?, ?, ?)', [student.id, parsed.startDate, parsed.endDate]);
        routine = get('SELECT * FROM routines WHERE student_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1', [student.id]);
      } else {
        // Extend end date if necessary
        if (parsed.endDate > routine.end_date) {
          run('UPDATE routines SET end_date = ? WHERE id = ?', [parsed.endDate, routine.id]);
        }
        if (parsed.startDate < routine.start_date) {
          run('UPDATE routines SET start_date = ? WHERE id = ?', [parsed.startDate, routine.id]);
        }
      }

      let importedCount = 0;
      for (const item of parsed.routineItems) {
        // Check if event already exists in this routine
        const existing = get('SELECT id FROM routine_items WHERE routine_id = ? AND title = ? AND start_datetime = ?', [routine.id, item.title, item.startDatetime]);
        if (!existing) {
          const subject = parsed.defaultSubject || guessSubject(item.title);
          run('INSERT INTO routine_items (routine_id, title, subject, start_datetime, end_datetime, notes, is_session, session_type) VALUES (?,?,?,?,?,?,?,?)',
            [routine.id, item.title, subject, item.startDatetime, item.endDatetime, item.notes, item.isSession ? 1 : 0, item.sessionType]);
          importedCount++;
        }
      }
      res.json({ success: true, student: { id: student.id, name: student.name }, eventsImported: importedCount, nextSessionDate: parsed.nextSessionDate });
    } else {
      res.json({ success: true, student: { id: student.id, name: student.name }, eventsImported: 0, nextSessionDate: parsed.nextSessionDate });
    }
  } catch (err) {
    console.error('Import error:', err);
    res.status(500).json({ error: err.message });
  }
});

function guessSubject(title) {
  const lower = title.toLowerCase();
  const physics = ['motion','force','energy','wave','light','electric','magnetic','mechanic','vector','gravit','momentum','periodic','straight line','dynamics','kinematics','thermodynamic','optic','nuclear','quantum'];
  const chemistry = ['chemical','reaction','acid','base','organic','inorganic','solubility','ksp','equilibrium','bond','atom','molecule','periodic table','electrochemistry','oxidation','redox','gunogoto','quantitative'];
  const math = ['algebra','calculus','trigonometry','geometry','matrix','probability','statistics','integration','differentiation','equation','function','logarithm','series','sequence','coordinate','permutation','combination','binomial','determinant','set','limit'];
  const biology = ['cell','dna','rna','protein','enzyme','genetics','evolution','ecology','anatomy','physiology','botany','zoology','microb','bio'];
  if (physics.some(k => lower.includes(k))) return 'Physics';
  if (chemistry.some(k => lower.includes(k))) return 'Chemistry';
  if (math.some(k => lower.includes(k))) return 'Math';
  if (biology.some(k => lower.includes(k))) return 'Biology';
  return null;
}

// ─── STUDENTS ──────────────────────────────────────────────────
app.get('/api/students', (req, res) => {
  const students = all(`
    SELECT s.*,
      (SELECT COUNT(*) FROM chapters WHERE student_id = s.id AND difficulty != 'not_done') as chapters_done,
      (SELECT COUNT(*) FROM chapters WHERE student_id = s.id) as chapters_total,
      (SELECT COUNT(*) FROM weak_chapters WHERE student_id = s.id AND addressed = 0) as weak_count
    FROM students s ORDER BY s.next_session_date ASC
  `);
  res.json(students);
});

app.post('/api/students', (req, res) => {
  const { name, email, phone, notes } = req.body;
  try {
    run('INSERT INTO students (name, email, phone, notes) VALUES (?,?,?,?)', [name, email, phone, notes]);
    res.json(get('SELECT * FROM students WHERE name = ?', [name]));
  } catch (err) { res.status(400).json({ error: err.message }); }
});

app.get('/api/students/:id', (req, res) => {
  const s = get('SELECT * FROM students WHERE id = ?', [req.params.id]);
  if (!s) return res.status(404).json({ error: 'Not found' });
  res.json(s);
});

app.put('/api/students/:id', (req, res) => {
  const { name, email, phone, notes, next_session_date, next_session_type } = req.body;
  const s = get('SELECT * FROM students WHERE id = ?', [req.params.id]);
  if (!s) return res.status(404).json({ error: 'Not found' });
  run('UPDATE students SET name=?, email=?, phone=?, notes=?, next_session_date=?, next_session_type=?, updated_at=datetime("now") WHERE id=?',
    [name ?? s.name, email ?? s.email, phone ?? s.phone, notes ?? s.notes, next_session_date ?? s.next_session_date, next_session_type ?? s.next_session_type, req.params.id]);
  res.json(get('SELECT * FROM students WHERE id = ?', [req.params.id]));
});

app.delete('/api/students/:id', (req, res) => {
  run('DELETE FROM chapters WHERE student_id = ?', [req.params.id]);
  run('DELETE FROM weak_chapters WHERE student_id = ?', [req.params.id]);
  run('DELETE FROM resources WHERE student_id = ?', [req.params.id]);
  const routines = all('SELECT id FROM routines WHERE student_id = ?', [req.params.id]);
  routines.forEach(r => run('DELETE FROM routine_items WHERE routine_id = ?', [r.id]));
  run('DELETE FROM routines WHERE student_id = ?', [req.params.id]);
  run('DELETE FROM sessions WHERE student_id = ?', [req.params.id]);
  run('DELETE FROM reminders WHERE student_id = ?', [req.params.id]);
  run('DELETE FROM students WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

// ─── RESOURCES ─────────────────────────────────────────────────
app.get('/api/students/:id/resources', (req, res) => {
  res.json(all('SELECT * FROM resources WHERE student_id = ? ORDER BY subject', [req.params.id]));
});
app.post('/api/students/:id/resources', (req, res) => {
  const { subject, resource_type, resource_name, notes } = req.body;
  run('INSERT INTO resources (student_id, subject, resource_type, resource_name, notes) VALUES (?,?,?,?,?)',
    [req.params.id, subject, resource_type || 'guide', resource_name, notes]);
  res.json(get('SELECT * FROM resources ORDER BY id DESC LIMIT 1'));
});
app.delete('/api/resources/:id', (req, res) => {
  run('DELETE FROM resources WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

// ─── CHAPTERS ──────────────────────────────────────────────────
app.get('/api/students/:id/chapters', (req, res) => {
  res.json(all('SELECT * FROM chapters WHERE student_id = ? ORDER BY subject, sort_order', [req.params.id]));
});
app.post('/api/students/:id/chapters', (req, res) => {
  const { subject, chapter_name, difficulty } = req.body;
  run('INSERT INTO chapters (student_id, subject, chapter_name, difficulty) VALUES (?,?,?,?)',
    [req.params.id, subject, chapter_name, difficulty || 'not_done']);
  res.json(get('SELECT * FROM chapters ORDER BY id DESC LIMIT 1'));
});
app.put('/api/chapters/:id', (req, res) => {
  const ch = get('SELECT * FROM chapters WHERE id = ?', [req.params.id]);
  if (!ch) return res.status(404).json({ error: 'Not found' });
  const { difficulty, chapter_name, subject } = req.body;
  run('UPDATE chapters SET difficulty=?, chapter_name=?, subject=? WHERE id=?',
    [difficulty ?? ch.difficulty, chapter_name ?? ch.chapter_name, subject ?? ch.subject, req.params.id]);
  res.json(get('SELECT * FROM chapters WHERE id = ?', [req.params.id]));
});
app.delete('/api/chapters/:id', (req, res) => {
  run('DELETE FROM chapters WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});
app.post('/api/students/:id/chapters/bulk', (req, res) => {
  const { chapters } = req.body;
  let order = 0;
  for (const item of chapters) {
    run('INSERT INTO chapters (student_id, subject, chapter_name, difficulty, sort_order) VALUES (?,?,?,?,?)',
      [req.params.id, item.subject, item.chapter_name, item.difficulty || 'not_done', order++]);
  }
  res.json(all('SELECT * FROM chapters WHERE student_id = ? ORDER BY subject, sort_order', [req.params.id]));
});

// ─── WEAK CHAPTERS ─────────────────────────────────────────────
app.get('/api/students/:id/weak-chapters', (req, res) => {
  res.json(all('SELECT * FROM weak_chapters WHERE student_id = ? ORDER BY created_at DESC', [req.params.id]));
});
app.post('/api/students/:id/weak-chapters', (req, res) => {
  const { chapter_name, subject, notes } = req.body;
  run('INSERT INTO weak_chapters (student_id, chapter_name, subject, notes) VALUES (?,?,?,?)',
    [req.params.id, chapter_name, subject, notes]);
  res.json(get('SELECT * FROM weak_chapters ORDER BY id DESC LIMIT 1'));
});
app.put('/api/weak-chapters/:id', (req, res) => {
  const w = get('SELECT * FROM weak_chapters WHERE id = ?', [req.params.id]);
  if (!w) return res.status(404).json({ error: 'Not found' });
  const { addressed, notes, chapter_name } = req.body;
  run('UPDATE weak_chapters SET addressed=?, notes=?, chapter_name=? WHERE id=?',
    [addressed ?? w.addressed, notes ?? w.notes, chapter_name ?? w.chapter_name, req.params.id]);
  res.json(get('SELECT * FROM weak_chapters WHERE id = ?', [req.params.id]));
});
app.delete('/api/weak-chapters/:id', (req, res) => {
  run('DELETE FROM weak_chapters WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

// ─── ROUTINES ──────────────────────────────────────────────────
app.get('/api/students/:id/routines', (req, res) => {
  res.json(all('SELECT * FROM routines WHERE student_id = ? ORDER BY created_at DESC', [req.params.id]));
});
app.get('/api/students/:id/active-routine', (req, res) => {
  const routine = get('SELECT * FROM routines WHERE student_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1', [req.params.id]);
  if (!routine) return res.json(null);
  const items = all('SELECT * FROM routine_items WHERE routine_id = ? ORDER BY start_datetime ASC', [routine.id]);
  res.json({ ...routine, items });
});
app.post('/api/students/:id/routines', (req, res) => {
  const { start_date, end_date } = req.body;
  run('UPDATE routines SET is_active = 0 WHERE student_id = ?', [req.params.id]);
  run('INSERT INTO routines (student_id, start_date, end_date) VALUES (?,?,?)', [req.params.id, start_date, end_date]);
  res.json(get('SELECT * FROM routines ORDER BY id DESC LIMIT 1'));
});
app.delete('/api/routines/:id', (req, res) => {
  run('DELETE FROM routine_items WHERE routine_id = ?', [req.params.id]);
  run('DELETE FROM routines WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.post('/api/routines/:id/duplicate', (req, res) => {
  const routine = get('SELECT * FROM routines WHERE id = ?', [req.params.id]);
  if (!routine) return res.status(404).json({ error: 'Not found' });
  const items = all('SELECT * FROM routine_items WHERE routine_id = ?', [routine.id]);

  const oldStart = new Date(routine.start_date);
  const oldEnd = new Date(routine.end_date);
  const duration = (oldEnd - oldStart) / 86400000;
  const newStart = new Date(oldEnd); newStart.setDate(newStart.getDate() + 1);
  const newEnd = new Date(newStart); newEnd.setDate(newEnd.getDate() + duration);
  const offsetMs = newStart - oldStart;

  run('UPDATE routines SET is_active = 0 WHERE student_id = ?', [routine.student_id]);
  run('INSERT INTO routines (student_id, start_date, end_date) VALUES (?,?,?)',
    [routine.student_id, newStart.toISOString().split('T')[0], newEnd.toISOString().split('T')[0]]);
  const newRoutine = get('SELECT * FROM routines ORDER BY id DESC LIMIT 1');

  for (const item of items) {
    const ns = new Date(new Date(item.start_datetime).getTime() + offsetMs);
    const ne = new Date(new Date(item.end_datetime).getTime() + offsetMs);
    run('INSERT INTO routine_items (routine_id,title,subject,start_datetime,end_datetime,notes,is_session,session_type) VALUES (?,?,?,?,?,?,?,?)',
      [newRoutine.id, item.title, item.subject, ns.toISOString(), ne.toISOString(), item.notes, item.is_session, item.session_type]);
  }

  // Recalc session
  const lastTask = get('SELECT * FROM routine_items WHERE routine_id = ? AND is_session = 0 ORDER BY end_datetime DESC LIMIT 1', [newRoutine.id]);
  if (lastTask) {
    run('UPDATE students SET next_session_date = ?, updated_at = datetime("now") WHERE id = ?',
      [lastTask.end_datetime.split('T')[0], routine.student_id]);
  }

  const newItems = all('SELECT * FROM routine_items WHERE routine_id = ?', [newRoutine.id]);
  res.json({ ...newRoutine, items: newItems });
});

// ─── ROUTINE ITEMS ─────────────────────────────────────────────
app.post('/api/routines/:id/items', (req, res) => {
  const { title, subject, start_datetime, end_datetime, notes, is_session, session_type } = req.body;
  run('INSERT INTO routine_items (routine_id,title,subject,start_datetime,end_datetime,notes,is_session,session_type) VALUES (?,?,?,?,?,?,?,?)',
    [req.params.id, title, subject, start_datetime, end_datetime, notes, is_session ? 1 : 0, session_type]);
  recalcNextSession(req.params.id);
  res.json(get('SELECT * FROM routine_items ORDER BY id DESC LIMIT 1'));
});
app.put('/api/routine-items/:id', (req, res) => {
  const item = get('SELECT * FROM routine_items WHERE id = ?', [req.params.id]);
  if (!item) return res.status(404).json({ error: 'Not found' });
  const { title, subject, start_datetime, end_datetime, notes, is_session, session_type, is_done, done_at } = req.body;
  run('UPDATE routine_items SET title=?,subject=?,start_datetime=?,end_datetime=?,notes=?,is_session=?,session_type=?,is_done=?,done_at=? WHERE id=?',
    [title??item.title??null, subject??item.subject??null, start_datetime??item.start_datetime??null, end_datetime??item.end_datetime??null, notes??item.notes??null, is_session??item.is_session??0, session_type??item.session_type??null, is_done??item.is_done??0, done_at??item.done_at??null, req.params.id]);
  recalcNextSession(item.routine_id);
  res.json(get('SELECT * FROM routine_items WHERE id = ?', [req.params.id]));
});
app.delete('/api/routine-items/:id', (req, res) => {
  const item = get('SELECT * FROM routine_items WHERE id = ?', [req.params.id]);
  if (item) { run('DELETE FROM routine_items WHERE id = ?', [req.params.id]); recalcNextSession(item.routine_id); }
  res.json({ success: true });
});

function recalcNextSession(routineId) {
  const routine = get('SELECT * FROM routines WHERE id = ?', [routineId]);
  if (!routine) return;
  const last = get('SELECT * FROM routine_items WHERE routine_id = ? AND is_session = 0 ORDER BY end_datetime DESC LIMIT 1', [routineId]);
  if (last) {
    run('UPDATE students SET next_session_date = ?, updated_at = datetime("now") WHERE id = ?',
      [last.end_datetime.split('T')[0], routine.student_id]);
  }
}

// ─── SESSIONS ──────────────────────────────────────────────────
app.get('/api/students/:id/sessions', (req, res) => {
  res.json(all('SELECT * FROM sessions WHERE student_id = ? ORDER BY session_date DESC', [req.params.id]));
});
app.post('/api/students/:id/sessions', (req, res) => {
  const { session_date, session_type, notes } = req.body;
  run('INSERT INTO sessions (student_id, session_date, session_type, notes) VALUES (?,?,?,?)',
    [req.params.id, session_date, session_type || 'mid-week', notes]);
  res.json(get('SELECT * FROM sessions ORDER BY id DESC LIMIT 1'));
});
app.delete('/api/sessions/:id', (req, res) => {
  run('DELETE FROM sessions WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

// ─── REMINDERS ─────────────────────────────────────────────────
app.get('/api/reminders', (req, res) => {
  res.json(all(`SELECT r.*, s.name as student_name FROM reminders r LEFT JOIN students s ON r.student_id = s.id WHERE r.is_dismissed = 0 ORDER BY r.remind_at ASC`));
});
app.get('/api/reminders/due', (req, res) => {
  const now = new Date().toISOString();
  res.json(all(`SELECT r.*, s.name as student_name FROM reminders r LEFT JOIN students s ON r.student_id = s.id WHERE r.is_dismissed = 0 AND r.remind_at <= ? ORDER BY r.remind_at ASC`, [now]));
});
app.post('/api/reminders', (req, res) => {
  const { student_id, title, remind_at, is_recurring, recurrence_days } = req.body;
  run('INSERT INTO reminders (student_id, title, remind_at, is_recurring, recurrence_days) VALUES (?,?,?,?,?)',
    [student_id, title, remind_at, is_recurring ? 1 : 0, recurrence_days]);
  res.json(get('SELECT * FROM reminders ORDER BY id DESC LIMIT 1'));
});
app.put('/api/reminders/:id/dismiss', (req, res) => {
  const r = get('SELECT * FROM reminders WHERE id = ?', [req.params.id]);
  if (!r) return res.status(404).json({ error: 'Not found' });
  if (r.is_recurring && r.recurrence_days) {
    const next = new Date(r.remind_at);
    next.setDate(next.getDate() + r.recurrence_days);
    run('INSERT INTO reminders (student_id, title, remind_at, is_recurring, recurrence_days) VALUES (?,?,?,?,?)',
      [r.student_id, r.title, next.toISOString(), 1, r.recurrence_days]);
  }
  run('UPDATE reminders SET is_dismissed = 1 WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});
app.delete('/api/reminders/:id', (req, res) => {
  run('DELETE FROM reminders WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

// ─── DASHBOARD STATS ───────────────────────────────────────────
app.get('/api/dashboard/stats', (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  const totalStudents = get('SELECT COUNT(*) as count FROM students').count;
  const sessionsToday = get('SELECT COUNT(*) as count FROM students WHERE next_session_date = ?', [today]).count;
  const overdue = get('SELECT COUNT(*) as count FROM students WHERE next_session_date < ?', [today]).count;
  const dueReminders = get('SELECT COUNT(*) as count FROM reminders WHERE is_dismissed = 0 AND remind_at <= ?', [new Date().toISOString()]).count;
  res.json({ totalStudents, sessionsToday, overdue, dueReminders });
});

app.get('/api/dashboard/today-tasks', (req, res) => {
  const today = new Date().toISOString().split('T')[0];
  const tasks = all(`
    SELECT r.student_id, s.name as student_name, ri.* 
    FROM routine_items ri
    JOIN routines r ON ri.routine_id = r.id
    JOIN students s ON r.student_id = s.id
    WHERE r.is_active = 1 AND (ri.start_datetime LIKE ? OR ri.end_datetime LIKE ?)
    ORDER BY ri.start_datetime ASC
  `, [today + '%', today + '%']);
  res.json(tasks);
});

// SPA fallback
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

// Start server after DB init
initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`\n  ✦ Student Mentorship Portal`);
    console.log(`  → Running at http://localhost:${PORT}\n`);
  });
}).catch(err => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});
