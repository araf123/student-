/* ─── Reminders View ─────────────────────────────────────────── */
const RemindersView = {
  async render(container) {
    container.innerHTML = '<div class="text-muted">Loading reminders...</div>';

    try {
      const [reminders, students] = await Promise.all([
        API.getReminders(),
        API.getStudents()
      ]);

      const now = new Date();

      container.innerHTML = `
        <div class="flex-between mb-16">
          <h2 class="section-title">Reminders</h2>
          <button class="btn btn-primary btn-sm" id="add-reminder-btn">+ New Reminder</button>
        </div>

        <div class="reminder-list">
          ${reminders.length === 0 ? '<div class="text-muted">No active reminders.</div>' : ''}
          ${reminders.map(r => {
            const remindDate = new Date(r.remind_at);
            const isDue = remindDate <= now;
            return `
              <div class="reminder-card ${isDue ? 'due' : ''}">
                <div class="reminder-dot ${isDue ? 'due' : 'upcoming'}"></div>
                <div class="reminder-info">
                  <div class="reminder-title">${r.title}</div>
                  <div class="reminder-meta">
                    ${r.student_name ? r.student_name + ' · ' : ''}
                    ${remindDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    ${r.is_recurring ? ' · Recurring every ' + r.recurrence_days + 'd' : ''}
                  </div>
                </div>
                <div style="display:flex; gap:4px;">
                  <button class="btn btn-ghost btn-sm rem-dismiss" data-rem-id="${r.id}">${isDue ? 'Done' : 'Dismiss'}</button>
                  <button class="icon-btn rem-del" data-rem-id="${r.id}" title="Delete">×</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      document.getElementById('add-reminder-btn')?.addEventListener('click', () => {
        RemindersView.showAddModal(students, container);
      });

      container.querySelectorAll('.rem-dismiss').forEach(btn => {
        btn.addEventListener('click', async () => {
          await API.dismissReminder(btn.dataset.remId);
          App.showToast('Reminder dismissed');
          RemindersView.render(container);
        });
      });

      container.querySelectorAll('.rem-del').forEach(btn => {
        btn.addEventListener('click', async () => {
          await API.deleteReminder(btn.dataset.remId);
          RemindersView.render(container);
        });
      });

    } catch (err) {
      container.innerHTML = `<div class="text-muted">Error: ${err.message}</div>`;
    }
  },

  showAddModal(students, container) {
    const modal = document.getElementById('confirm-modal');
    document.getElementById('confirm-title').textContent = 'New Reminder';
    document.getElementById('confirm-message').innerHTML = `
      <div class="form-group">
        <label class="form-label">Title</label>
        <input type="text" class="form-input" id="rem-title" placeholder="e.g. Take session with Ahnaf">
      </div>
      <div class="form-group">
        <label class="form-label">Student (optional)</label>
        <select class="form-select" id="rem-student">
          <option value="">General reminder</option>
          ${students.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Remind At</label>
        <input type="datetime-local" class="form-input" id="rem-at">
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">
            <input type="checkbox" id="rem-recurring"> Recurring
          </label>
        </div>
        <div class="form-group">
          <label class="form-label">Every N days</label>
          <input type="number" class="form-input" id="rem-days" value="7" min="1">
        </div>
      </div>
    `;
    const okBtn = document.getElementById('confirm-ok');
    okBtn.textContent = 'Create';
    okBtn.className = 'btn btn-primary';
    okBtn.onclick = async () => {
      const title = document.getElementById('rem-title').value.trim();
      const remindAt = document.getElementById('rem-at').value;
      if (!title || !remindAt) return;
      await API.addReminder({
        title,
        student_id: document.getElementById('rem-student').value || null,
        remind_at: new Date(remindAt).toISOString(),
        is_recurring: document.getElementById('rem-recurring').checked,
        recurrence_days: parseInt(document.getElementById('rem-days').value) || 7,
      });
      modal.classList.add('hidden');
      App.showToast('Reminder created');
      RemindersView.render(container);
    };
    modal.classList.remove('hidden');
  },

  async checkDueReminders() {
    try {
      const due = await API.getDueReminders();
      const badge = document.getElementById('reminder-badge');
      const count = badge?.querySelector('.badge-count');
      if (due.length > 0) {
        badge?.classList.remove('hidden');
        if (count) count.textContent = due.length;
        // Browser notification
        if (Notification.permission === 'granted' && due.length > 0) {
          const latest = due[0];
          new Notification('Mentor Portal', { body: latest.title, icon: '/favicon.ico' });
        }
      } else {
        badge?.classList.add('hidden');
      }
    } catch (e) { /* silently fail */ }
  }
};
