/* ─── Dashboard View ─────────────────────────────────────────── */
const Dashboard = {
  async render(container) {
    container.innerHTML = '<div class="loading">Loading...</div>';

    try {
      const [stats, students, todayTasks] = await Promise.all([
        API.getStats(),
        API.getStudents(),
        API.getTodayTasks()
      ]);

      const today = new Date().toISOString().split('T')[0];

      container.innerHTML = `
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-label">Total Students</div>
            <div class="stat-value">${stats.totalStudents}</div>
          </div>
          <div class="stat-card ${stats.sessionsToday > 0 ? 'warning' : ''}">
            <div class="stat-label">Sessions Today</div>
            <div class="stat-value">${stats.sessionsToday}</div>
          </div>
          <div class="stat-card ${stats.overdue > 0 ? 'danger' : ''}">
            <div class="stat-label">Overdue</div>
            <div class="stat-value">${stats.overdue}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Due Reminders</div>
            <div class="stat-value">${stats.dueReminders}</div>
          </div>
        </div>

        <div class="search-wrap">
          <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input type="text" class="search-input" id="student-search" placeholder="Search students...">
        </div>

        <div class="section-header">
          <h2 class="section-title">Students</h2>
          <button class="btn btn-primary btn-sm" id="add-student-btn">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            Add Student
          </button>
        </div>

        <div class="student-grid" id="student-grid">
          ${students.length === 0 ? Dashboard.emptyState() : students.map(s => Dashboard.studentCard(s, today, todayTasks.filter(t => t.student_id === s.id))).join('')}
        </div>
      `;

      // Event listeners
      document.getElementById('student-search')?.addEventListener('input', (e) => {
        Dashboard.filterStudents(e.target.value);
      });

      document.getElementById('add-student-btn')?.addEventListener('click', () => {
        Dashboard.showAddStudentModal();
      });

      document.querySelectorAll('.student-card').forEach(card => {
        card.addEventListener('click', () => {
          const id = card.dataset.studentId;
          App.navigate('student', id);
        });
      });

      document.querySelectorAll('.card-delete-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const id = btn.dataset.studentId;
          const studentName = document.querySelector(`.student-card[data-student-id="${id}"] .student-name`).textContent;
          App.confirm('Delete Student', `Are you sure you want to delete ${studentName}? This cannot be undone.`, async () => {
            await API.deleteStudent(id);
            App.showToast('Student deleted');
            Dashboard.render(container);
          });
        });
      });

      document.querySelectorAll('.task-check').forEach(cb => {
        cb.addEventListener('click', (e) => e.stopPropagation()); // prevent card click
        cb.addEventListener('change', async (e) => {
          await API.toggleRoutineItem(cb.dataset.taskId, cb.checked);
          Dashboard.render(container); // re-render to sink done task to bottom
        });
      });

    } catch (err) {
      container.innerHTML = `<div class="empty-state"><p>Error loading dashboard: ${err.message}</p></div>`;
    }
  },

  studentCard(student, today, tasks = []) {
    const progress = student.chapters_total > 0
      ? Math.round((student.chapters_done / student.chapters_total) * 100) : 0;

    let badgeClass = 'badge-none';
    let badgeText = 'No session';
    if (student.next_session_date) {
      if (student.next_session_date < today) { badgeClass = 'badge-overdue'; badgeText = 'Overdue'; }
      else if (student.next_session_date === today) { badgeClass = 'badge-today'; badgeText = 'Today'; }
      else { badgeClass = 'badge-ok'; badgeText = Dashboard.formatDate(student.next_session_date); }
    }

    const progressColor = progress >= 70 ? 'progress-green' : 'progress-amber';

    // Sort tasks: undone first, done last
    const sortedTasks = [...tasks].sort((a, b) => {
      if (a.is_done && !b.is_done) return 1;
      if (!a.is_done && b.is_done) return -1;
      return a.start_datetime.localeCompare(b.start_datetime);
    });

    const tasksHtml = sortedTasks.length > 0 ? `
      <div class="card-tasks-divider"></div>
      <div class="card-tasks">
        ${sortedTasks.map(t => {
          const startTime = RoutineView.fmtTime(t.start_datetime);
          const endTime = RoutineView.fmtTime(t.end_datetime);
          return `
            <div class="card-task ${t.is_done ? 'task-done' : ''}">
              <input type="checkbox" class="task-check" data-task-id="${t.id}" ${t.is_done ? 'checked' : ''}>
              <div class="task-info">
                <div class="task-title">${t.title}</div>
                <div class="task-time">${startTime} - ${endTime}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    return `
      <div class="card card-clickable student-card" data-student-id="${student.id}" data-name="${student.name.toLowerCase()}">
        <button class="icon-btn card-delete-btn" data-student-id="${student.id}" title="Delete Student">×</button>
        <div class="student-card-header">
          <span class="student-name">${student.name}</span>
          <span class="student-badge ${badgeClass}">${badgeText}</span>
        </div>
        <div class="student-meta">
          <div class="student-meta-row">
            <span>Chapters</span>
            <span>${student.chapters_done}/${student.chapters_total}</span>
          </div>
          <div class="progress-bar-wrap">
            <div class="progress-bar-fill ${progressColor}" style="width: ${progress}%"></div>
          </div>
          ${student.weak_count > 0 ? `<div class="student-meta-row"><span>Weak chapters</span><span style="color: var(--red)">${student.weak_count}</span></div>` : ''}
        </div>
        ${tasksHtml}
      </div>
    `;
  },

  emptyState() {
    return `
      <div class="empty-state" style="grid-column: 1/-1">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
        </svg>
        <p>No students yet. Import an ICS file or add one manually.</p>
      </div>
    `;
  },

  filterStudents(query) {
    const q = query.toLowerCase();
    document.querySelectorAll('.student-card').forEach(card => {
      const name = card.dataset.name;
      card.style.display = name.includes(q) ? '' : 'none';
    });
  },

  showAddStudentModal() {
    const modal = document.getElementById('confirm-modal');
    document.getElementById('confirm-title').textContent = 'Add Student';
    document.getElementById('confirm-message').innerHTML = `
      <div class="form-group">
        <label class="form-label">Student Name</label>
        <input type="text" class="form-input" id="new-student-name" placeholder="Enter name">
      </div>
      <div class="form-group">
        <label class="form-label">Notes (optional)</label>
        <textarea class="form-textarea" id="new-student-notes" placeholder="Any initial notes..."></textarea>
      </div>
    `;
    const okBtn = document.getElementById('confirm-ok');
    okBtn.textContent = 'Add';
    okBtn.className = 'btn btn-primary';
    okBtn.onclick = async () => {
      const name = document.getElementById('new-student-name').value.trim();
      if (!name) return;
      try {
        await API.createStudent({ name, notes: document.getElementById('new-student-notes').value });
        modal.classList.add('hidden');
        App.showToast('Student added');
        Dashboard.render(document.getElementById('view-container'));
      } catch (err) { App.showToast(err.message, 'error'); }
    };
    modal.classList.remove('hidden');
  },

  formatDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
};
