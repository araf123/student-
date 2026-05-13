/* ─── Routine View ───────────────────────────────────────────── */
const RoutineView = {
  async render(container, studentId) {
    container.innerHTML = '<div class="text-muted">Loading routine...</div>';

    try {
      const routine = await API.getActiveRoutine(studentId);

      if (!routine) {
        container.innerHTML = `
          <div class="empty-state">
            <p>No active routine. Create one or import from ICS.</p>
            <button class="btn btn-primary btn-sm" id="create-routine-btn">Create Routine</button>
          </div>
        `;
        document.getElementById('create-routine-btn')?.addEventListener('click', () => {
          RoutineView.showCreateModal(studentId, container);
        });
        return;
      }

      // Group items by date
      const dayGroups = {};
      (routine.items || []).forEach(item => {
        const day = item.start_datetime.split('T')[0];
        if (!dayGroups[day]) dayGroups[day] = [];
        dayGroups[day].push(item);
      });

      const sortedDays = Object.keys(dayGroups).sort();
      const today = new Date().toISOString().split('T')[0];
      const upcomingDays = [];
      const passedDays = [];

      sortedDays.forEach(day => {
        if (day < today) {
          passedDays.push(day);
        } else {
          upcomingDays.push(day);
        }
      });

      container.innerHTML = `
        <div class="flex-between mb-16">
          <div>
            <span class="text-sm text-muted">
              ${RoutineView.fmtDate(routine.start_date)} → ${RoutineView.fmtDate(routine.end_date)}
            </span>
          </div>
          <div style="display:flex; gap:8px;">
            <button class="btn btn-ghost btn-sm" id="add-item-btn">+ Add Task</button>
            <button class="btn btn-ghost btn-sm" id="add-session-btn">+ Mid-week Session</button>
            <button class="btn btn-blue btn-sm" id="dup-routine-btn">Duplicate for Next Period</button>
          </div>
        </div>

        <div class="routine-timeline">
          ${upcomingDays.map(day => `
            <div class="routine-day">
              <div class="routine-day-header">
                ${RoutineView.fmtDayHeader(day)}
                <button class="icon-btn mark-all-done" data-day="${day}" title="Mark all done" style="margin-left: 8px; font-size: 1rem; padding: 2px;">✓</button>
              </div>
              <div class="routine-items">
                ${dayGroups[day].map(item => RoutineView.renderItem(item)).join('')}
              </div>
            </div>
          `).join('')}

          ${passedDays.length > 0 ? `
            <div class="routine-section-divider">
              <h3 style="margin-top: 24px; margin-bottom: 16px; color: var(--text-muted); font-size: 0.9rem; font-weight: 600; border-bottom: 1px solid var(--border); padding-bottom: 8px;">Passed</h3>
            </div>
            ${passedDays.map(day => `
              <div class="routine-day" style="opacity: 0.8;">
                <div class="routine-day-header">
                  ${RoutineView.fmtDayHeader(day)}
                  <button class="icon-btn mark-all-done" data-day="${day}" title="Mark all done" style="margin-left: 8px; font-size: 1rem; padding: 2px;">✓</button>
                </div>
                <div class="routine-items">
                  ${dayGroups[day].map(item => RoutineView.renderItem(item)).join('')}
                </div>
              </div>
            `).join('')}
          ` : ''}

          ${sortedDays.length === 0 ? '<div class="text-muted">No items in this routine yet.</div>' : ''}
        </div>
      `;

      // Event listeners
      document.getElementById('add-item-btn')?.addEventListener('click', () => {
        RoutineView.showAddItemModal(routine.id, studentId, container);
      });

      document.getElementById('add-session-btn')?.addEventListener('click', () => {
        RoutineView.showAddSessionModal(studentId, container);
      });

      document.getElementById('dup-routine-btn')?.addEventListener('click', async () => {
        try {
          await API.duplicateRoutine(routine.id);
          App.showToast('Routine duplicated');
          RoutineView.render(container, studentId);
        } catch (err) { App.showToast(err.message, 'error'); }
      });

      // Item actions
      container.querySelectorAll('.ri-edit').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          RoutineView.showEditItemModal(btn.dataset.itemId, routine.id, studentId, container);
        });
      });

      container.querySelectorAll('.ri-del').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          await API.deleteRoutineItem(btn.dataset.itemId);
          App.showToast('Item removed');
          RoutineView.render(container, studentId);
        });
      });

      container.querySelectorAll('.task-check').forEach(cb => {
        cb.addEventListener('change', async (e) => {
          await API.toggleRoutineItem(cb.dataset.taskId, cb.checked);
          RoutineView.render(container, studentId);
        });
      });

      container.querySelectorAll('.mark-all-done').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const day = btn.dataset.day;
          const items = dayGroups[day];
          if (items) {
            let changed = false;
            for (const item of items) {
              if (!item.is_done) {
                await API.toggleRoutineItem(item.id, true);
                changed = true;
              }
            }
            if (changed) {
              App.showToast('Tasks marked as done');
              RoutineView.render(container, studentId);
            }
          }
        });
      });

    } catch (err) {
      container.innerHTML = `<div class="text-muted">Error: ${err.message}</div>`;
    }
  },

  renderItem(item) {
    const startTime = RoutineView.fmtTime(item.start_datetime);
    const endTime = RoutineView.fmtTime(item.end_datetime);
    const isSession = item.is_session;
    
    let isOverdue = false;
    if (!item.is_done && item.end_datetime) {
      const today = new Date().toISOString().split('T')[0];
      const endDay = item.end_datetime.split('T')[0];
      if (endDay < today) isOverdue = true;
    }

    return `
      <div class="routine-item ${isSession ? 'session' : ''} ${item.is_done ? 'task-done' : ''}">
        <input type="checkbox" class="task-check" data-task-id="${item.id}" ${item.is_done ? 'checked' : ''} style="margin-right: 12px; transform: scale(1.2);">
        <div class="routine-item-time">${startTime} – ${endTime}</div>
        <div class="routine-item-title" style="${item.is_done ? 'text-decoration: line-through; opacity: 0.6;' : ''}">${item.title}</div>
        ${item.subject ? `<span class="routine-item-subject">${item.subject}</span>` : ''}
        ${isSession ? '<span class="routine-item-subject" style="background:var(--blue-light);color:var(--blue)">Session</span>' : ''}
        ${isOverdue ? '<span class="routine-item-subject" style="background:var(--red-light);color:var(--red)">Overdue</span>' : ''}
        <div class="routine-item-actions">
          <button class="icon-btn ri-edit" data-item-id="${item.id}" title="Edit">✎</button>
          <button class="icon-btn ri-del" data-item-id="${item.id}" title="Delete">×</button>
        </div>
      </div>
    `;
  },

  showCreateModal(studentId, container) {
    const modal = document.getElementById('confirm-modal');
    const today = new Date().toISOString().split('T')[0];
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];

    document.getElementById('confirm-title').textContent = 'Create Routine';
    document.getElementById('confirm-message').innerHTML = `
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Start Date</label>
          <input type="date" class="form-input" id="rt-start" value="${today}">
        </div>
        <div class="form-group">
          <label class="form-label">End Date</label>
          <input type="date" class="form-input" id="rt-end" value="${nextWeek}">
        </div>
      </div>
    `;
    const okBtn = document.getElementById('confirm-ok');
    okBtn.textContent = 'Create';
    okBtn.className = 'btn btn-primary';
    okBtn.onclick = async () => {
      const start = document.getElementById('rt-start').value;
      const end = document.getElementById('rt-end').value;
      if (!start || !end) return;
      await API.createRoutine(studentId, { start_date: start, end_date: end });
      modal.classList.add('hidden');
      App.showToast('Routine created');
      RoutineView.render(container, studentId);
    };
    modal.classList.remove('hidden');
  },

  showAddItemModal(routineId, studentId, container) {
    const modal = document.getElementById('confirm-modal');
    document.getElementById('confirm-title').textContent = 'Add Routine Task';
    document.getElementById('confirm-message').innerHTML = `
      <div class="form-group">
        <label class="form-label">Title</label>
        <input type="text" class="form-input" id="ri-title" placeholder="e.g. Periodic Motion">
      </div>
      <div class="form-group">
        <label class="form-label">Subject</label>
        <select class="form-select" id="ri-subject">
          <option value="">None</option>
          <option value="Physics">Physics</option>
          <option value="Chemistry">Chemistry</option>
          <option value="Math">Math</option>
          <option value="Biology">Biology</option>
        </select>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Start</label>
          <input type="datetime-local" class="form-input" id="ri-start">
        </div>
        <div class="form-group">
          <label class="form-label">End</label>
          <input type="datetime-local" class="form-input" id="ri-end">
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Notes</label>
        <textarea class="form-textarea" id="ri-notes" rows="2"></textarea>
      </div>
    `;
    const okBtn = document.getElementById('confirm-ok');
    okBtn.textContent = 'Add';
    okBtn.className = 'btn btn-primary';
    okBtn.onclick = async () => {
      const title = document.getElementById('ri-title').value.trim();
      if (!title) return;
      await API.addRoutineItem(routineId, {
        title,
        subject: document.getElementById('ri-subject').value || null,
        start_datetime: document.getElementById('ri-start').value,
        end_datetime: document.getElementById('ri-end').value,
        notes: document.getElementById('ri-notes').value,
      });
      modal.classList.add('hidden');
      App.showToast('Task added');
      RoutineView.render(container, studentId);
    };
    modal.classList.remove('hidden');
  },

  showAddSessionModal(studentId, container) {
    const modal = document.getElementById('confirm-modal');
    document.getElementById('confirm-title').textContent = 'Add Mid-week Session';
    document.getElementById('confirm-message').innerHTML = `
      <div class="form-group">
        <label class="form-label">Session Date</label>
        <input type="date" class="form-input" id="sess-date">
      </div>
      <div class="form-group">
        <label class="form-label">Notes</label>
        <textarea class="form-textarea" id="sess-notes" rows="2" placeholder="What to cover..."></textarea>
      </div>
    `;
    const okBtn = document.getElementById('confirm-ok');
    okBtn.textContent = 'Add Session';
    okBtn.className = 'btn btn-blue';
    okBtn.onclick = async () => {
      const date = document.getElementById('sess-date').value;
      if (!date) return;
      await API.addSession(studentId, {
        session_date: date,
        session_type: 'mid-week',
        notes: document.getElementById('sess-notes').value,
      });
      modal.classList.add('hidden');
      App.showToast('Mid-week session added');
      RoutineView.render(container, studentId);
    };
    modal.classList.remove('hidden');
  },

  async showEditItemModal(itemId, routineId, studentId, container) {
    // Fetch current data by looking at DOM or re-fetch
    const modal = document.getElementById('confirm-modal');
    document.getElementById('confirm-title').textContent = 'Edit Task';
    document.getElementById('confirm-message').innerHTML = `
      <div class="form-group">
        <label class="form-label">Title</label>
        <input type="text" class="form-input" id="rie-title" placeholder="Task title">
      </div>
      <div class="form-group">
        <label class="form-label">Subject</label>
        <select class="form-select" id="rie-subject">
          <option value="">None</option>
          <option value="Physics">Physics</option>
          <option value="Chemistry">Chemistry</option>
          <option value="Math">Math</option>
          <option value="Biology">Biology</option>
        </select>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Start</label>
          <input type="datetime-local" class="form-input" id="rie-start">
        </div>
        <div class="form-group">
          <label class="form-label">End</label>
          <input type="datetime-local" class="form-input" id="rie-end">
        </div>
      </div>
    `;
    const okBtn = document.getElementById('confirm-ok');
    okBtn.textContent = 'Save';
    okBtn.className = 'btn btn-primary';
    okBtn.onclick = async () => {
      const data = {};
      const t = document.getElementById('rie-title').value.trim();
      if (t) data.title = t;
      const s = document.getElementById('rie-subject').value;
      if (s) data.subject = s;
      const st = document.getElementById('rie-start').value;
      if (st) data.start_datetime = st;
      const en = document.getElementById('rie-end').value;
      if (en) data.end_datetime = en;
      await API.updateRoutineItem(itemId, data);
      modal.classList.add('hidden');
      App.showToast('Task updated');
      RoutineView.render(container, studentId);
    };
    modal.classList.remove('hidden');
  },

  fmtDate(d) {
    if (!d) return '—';
    return new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  },

  fmtDayHeader(d) {
    const date = new Date(d + 'T00:00:00');
    return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  },

  fmtTime(dt) {
    if (!dt) return '';
    const d = new Date(dt);
    if (isNaN(d.getTime())) {
      // Try parsing as ISO without timezone
      const parts = dt.split('T');
      if (parts[1]) return parts[1].substring(0, 5);
      return dt;
    }
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  }
};
