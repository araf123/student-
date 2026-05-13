/* ─── Student Detail View ────────────────────────────────────── */
const StudentView = {
  currentId: null,

  async render(container, studentId) {
    this.currentId = studentId;
    container.innerHTML = '<div class="loading">Loading...</div>';

    try {
      const [student, chapters, weakChapters, resources] = await Promise.all([
        API.getStudent(studentId),
        API.getChapters(studentId),
        API.getWeakChapters(studentId),
        API.getResources(studentId)
      ]);

      const nextSession = student.next_session_date
        ? new Date(student.next_session_date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
        : 'Not set';

      container.innerHTML = `
        <div class="detail-header">
          <button class="btn btn-ghost btn-sm back-btn" id="back-btn">← Back</button>
          <div>
            <div class="detail-title">${student.name}</div>
            <div class="detail-subtitle">Next session: ${nextSession} · ${student.next_session_type || 'end-of-routine'}</div>
          </div>
          <div style="margin-left:auto; display:flex; gap:8px;">
            <button class="btn btn-ghost btn-sm" id="edit-student-btn">Edit</button>
            <button class="btn btn-danger btn-sm" id="delete-student-btn">Delete</button>
          </div>
        </div>

        <div class="tabs" id="student-tabs">
          <button class="tab active" data-tab="chapters">Chapters</button>
          <button class="tab" data-tab="weak">Weak Areas</button>
          <button class="tab" data-tab="routine">Routine</button>
          <button class="tab" data-tab="resources">Resources</button>
          <button class="tab" data-tab="notes">Notes</button>
        </div>

        <div id="tab-chapters" class="tab-content active"></div>
        <div id="tab-weak" class="tab-content"></div>
        <div id="tab-routine" class="tab-content"></div>
        <div id="tab-resources" class="tab-content"></div>
        <div id="tab-notes" class="tab-content"></div>
      `;

      // Tab switching
      document.querySelectorAll('#student-tabs .tab').forEach(tab => {
        tab.addEventListener('click', () => {
          document.querySelectorAll('#student-tabs .tab').forEach(t => t.classList.remove('active'));
          document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
          tab.classList.add('active');
          document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
        });
      });

      document.getElementById('back-btn').addEventListener('click', () => App.navigate('dashboard'));
      document.getElementById('delete-student-btn').addEventListener('click', () => {
        App.confirm('Delete Student', `Are you sure you want to delete ${student.name}? This cannot be undone.`, async () => {
          await API.deleteStudent(studentId);
          App.showToast('Student deleted');
          App.navigate('dashboard');
        });
      });
      document.getElementById('edit-student-btn').addEventListener('click', () => StudentView.showEditModal(student));

      // Render tabs
      StudentView.renderChapters(document.getElementById('tab-chapters'), chapters, studentId);
      StudentView.renderWeakChapters(document.getElementById('tab-weak'), weakChapters, studentId);
      RoutineView.render(document.getElementById('tab-routine'), studentId);
      StudentView.renderResources(document.getElementById('tab-resources'), resources, studentId);
      StudentView.renderNotes(document.getElementById('tab-notes'), student);

    } catch (err) {
      container.innerHTML = `<div class="empty-state"><p>Error: ${err.message}</p></div>`;
    }
  },

  /* ── CHAPTERS ─────────────────────────────────────────────── */
  renderChapters(el, chapters, studentId) {
    const subjects = ['Physics', 'Chemistry', 'Math', 'Biology'];
    const grouped = {};
    subjects.forEach(s => grouped[s] = []);
    chapters.forEach(ch => {
      if (grouped[ch.subject]) grouped[ch.subject].push(ch);
      else {
        grouped[ch.subject] = grouped[ch.subject] || [];
        grouped[ch.subject].push(ch);
      }
    });

    // Stats
    const total = chapters.length;
    const easy = chapters.filter(c => c.difficulty === 'easy').length;
    const medium = chapters.filter(c => c.difficulty === 'medium').length;
    const hard = chapters.filter(c => c.difficulty === 'hard').length;
    const notDone = chapters.filter(c => c.difficulty === 'not_done').length;

    el.innerHTML = `
      <div class="flex-between mb-16">
        <div style="display:flex; gap:16px; font-size:0.8rem;">
          <span><span class="diff-tag diff-easy">Easy</span> ${easy}</span>
          <span><span class="diff-tag diff-medium">Medium</span> ${medium}</span>
          <span><span class="diff-tag diff-hard">Hard</span> ${hard}</span>
          <span><span class="diff-tag diff-not_done">Not Done</span> ${notDone}</span>
        </div>
      </div>

      <div class="inline-form mb-16">
        <div class="form-group">
          <select class="form-select" id="ch-subject">
            ${subjects.map(s => `<option value="${s}">${s}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="flex:2">
          <input type="text" class="form-input" id="ch-name" placeholder="Chapter name">
        </div>
        <button class="btn btn-primary btn-sm" id="add-ch-btn">Add</button>
      </div>

      ${subjects.map(subj => {
        const chs = grouped[subj] || [];
        if (chs.length === 0 && total > 0) return '';
        return `
          <div class="mb-24">
            <h3 style="font-size:0.9rem; font-weight:600; margin-bottom:8px;">${subj}</h3>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Chapter</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  ${chs.map(ch => `
                    <tr>
                      <td>${ch.chapter_name}</td>
                      <td>
                        <select class="form-select ch-diff-select" data-ch-id="${ch.id}" style="width:auto; padding:4px 8px; font-size:0.8rem;">
                          <option value="not_done" ${ch.difficulty === 'not_done' ? 'selected' : ''}>Not Done</option>
                          <option value="easy" ${ch.difficulty === 'easy' ? 'selected' : ''}>Easy</option>
                          <option value="medium" ${ch.difficulty === 'medium' ? 'selected' : ''}>Medium</option>
                          <option value="hard" ${ch.difficulty === 'hard' ? 'selected' : ''}>Hard</option>
                        </select>
                      </td>
                      <td><button class="icon-btn ch-del" data-ch-id="${ch.id}" title="Delete">×</button></td>
                    </tr>
                  `).join('')}
                  ${chs.length === 0 ? '<tr><td colspan="3" class="text-muted">No chapters yet</td></tr>' : ''}
                </tbody>
              </table>
            </div>
          </div>
        `;
      }).join('')}
    `;

    // Add chapter
    document.getElementById('add-ch-btn')?.addEventListener('click', async () => {
      const name = document.getElementById('ch-name').value.trim();
      const subject = document.getElementById('ch-subject').value;
      if (!name) return;
      await API.addChapter(studentId, { subject, chapter_name: name });
      App.showToast('Chapter added');
      const chs = await API.getChapters(studentId);
      StudentView.renderChapters(el, chs, studentId);
    });

    // Difficulty change
    el.querySelectorAll('.ch-diff-select').forEach(sel => {
      sel.addEventListener('change', async () => {
        await API.updateChapter(sel.dataset.chId, { difficulty: sel.value });
        App.showToast('Updated');
        const chs = await API.getChapters(studentId);
        StudentView.renderChapters(el, chs, studentId);
      });
    });

    // Delete chapter
    el.querySelectorAll('.ch-del').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await API.deleteChapter(btn.dataset.chId);
        const chs = await API.getChapters(studentId);
        StudentView.renderChapters(el, chs, studentId);
      });
    });
  },

  /* ── WEAK CHAPTERS ────────────────────────────────────────── */
  renderWeakChapters(el, weakChapters, studentId) {
    const active = weakChapters.filter(w => w.addressed == 0 || !w.addressed);
    const addressed = weakChapters.filter(w => w.addressed == 1);

    el.innerHTML = `
      <div class="inline-form mb-16">
        <div class="form-group">
          <select class="form-select" id="wk-subject">
            <option value="">Subject (optional)</option>
            <option value="Physics">Physics</option>
            <option value="Chemistry">Chemistry</option>
            <option value="Math">Math</option>
            <option value="Biology">Biology</option>
          </select>
        </div>
        <div class="form-group" style="flex:2">
          <input type="text" class="form-input" id="wk-name" placeholder="Weak chapter/topic name">
        </div>
        <button class="btn btn-primary btn-sm" id="add-wk-btn">Add</button>
      </div>

      <div class="weak-list">
        ${active.length === 0 ? '<div class="text-muted">No weak chapters reported yet.</div>' : ''}
        ${active.map(w => `
          <div class="weak-item">
            <input type="checkbox" class="wk-check" data-wk-id="${w.id}" title="Mark as addressed">
            <div class="weak-item-text">
              <div>${w.chapter_name}</div>
              ${w.subject ? `<div class="weak-item-subject">${w.subject}</div>` : ''}
              ${w.notes ? `<div class="text-sm text-muted">${w.notes}</div>` : ''}
            </div>
            <button class="icon-btn wk-del" data-wk-id="${w.id}" title="Delete">×</button>
          </div>
        `).join('')}
      </div>

      ${addressed.length > 0 ? `
        <h4 class="text-muted mt-16 mb-8" style="font-size:0.8rem;">Addressed (${addressed.length})</h4>
        <div class="weak-list">
          ${addressed.map(w => `
            <div class="weak-item addressed">
              <input type="checkbox" checked class="wk-check" data-wk-id="${w.id}" title="Unmark">
              <div class="weak-item-text">${w.chapter_name} ${w.subject ? `· ${w.subject}` : ''}</div>
              <button class="icon-btn wk-del" data-wk-id="${w.id}">×</button>
            </div>
          `).join('')}
        </div>
      ` : ''}
    `;

    document.getElementById('add-wk-btn')?.addEventListener('click', async () => {
      const name = document.getElementById('wk-name').value.trim();
      if (!name) return;
      const subject = document.getElementById('wk-subject').value || null;
      await API.addWeakChapter(studentId, { chapter_name: name, subject });
      App.showToast('Weak chapter added');
      const wks = await API.getWeakChapters(studentId);
      StudentView.renderWeakChapters(el, wks, studentId);
    });

    el.querySelectorAll('.wk-check').forEach(cb => {
      cb.addEventListener('change', async () => {
        await API.updateWeakChapter(cb.dataset.wkId, { addressed: cb.checked ? 1 : 0 });
        const wks = await API.getWeakChapters(studentId);
        StudentView.renderWeakChapters(el, wks, studentId);
      });
    });

    el.querySelectorAll('.wk-del').forEach(btn => {
      btn.addEventListener('click', async () => {
        await API.deleteWeakChapter(btn.dataset.wkId);
        const wks = await API.getWeakChapters(studentId);
        StudentView.renderWeakChapters(el, wks, studentId);
      });
    });
  },

  /* ── RESOURCES ────────────────────────────────────────────── */
  renderResources(el, resources, studentId) {
    el.innerHTML = `
      <div class="inline-form mb-16">
        <div class="form-group">
          <select class="form-select" id="res-subject">
            <option value="Physics">Physics</option>
            <option value="Chemistry">Chemistry</option>
            <option value="Math">Math</option>
            <option value="Biology">Biology</option>
          </select>
        </div>
        <div class="form-group">
          <select class="form-select" id="res-type">
            <option value="guide">Guide</option>
            <option value="question_bank">Question Bank</option>
          </select>
        </div>
        <div class="form-group" style="flex:2">
          <input type="text" class="form-input" id="res-name" placeholder="Resource name">
        </div>
        <button class="btn btn-primary btn-sm" id="add-res-btn">Add</button>
      </div>

      <div class="resource-grid">
        ${resources.length === 0 ? '<div class="text-muted">No resources added yet.</div>' : ''}
        ${resources.map(r => `
          <div class="resource-card">
            <div class="resource-type">${r.resource_type.replace('_', ' ')}</div>
            <div class="resource-name">${r.resource_name}</div>
            <div class="resource-subject">${r.subject}</div>
            <button class="icon-btn resource-delete res-del" data-res-id="${r.id}">×</button>
          </div>
        `).join('')}
      </div>
    `;

    document.getElementById('add-res-btn')?.addEventListener('click', async () => {
      const name = document.getElementById('res-name').value.trim();
      if (!name) return;
      await API.addResource(studentId, {
        subject: document.getElementById('res-subject').value,
        resource_type: document.getElementById('res-type').value,
        resource_name: name
      });
      App.showToast('Resource added');
      const rs = await API.getResources(studentId);
      StudentView.renderResources(el, rs, studentId);
    });

    el.querySelectorAll('.res-del').forEach(btn => {
      btn.addEventListener('click', async () => {
        await API.deleteResource(btn.dataset.resId);
        const rs = await API.getResources(studentId);
        StudentView.renderResources(el, rs, studentId);
      });
    });
  },

  /* ── NOTES ────────────────────────────────────────────────── */
  renderNotes(el, student) {
    el.innerHTML = `
      <div class="form-group">
        <textarea class="form-textarea" id="student-notes" rows="8" placeholder="Session notes, observations...">${student.notes || ''}</textarea>
      </div>
      <button class="btn btn-primary btn-sm" id="save-notes-btn">Save Notes</button>
    `;

    document.getElementById('save-notes-btn')?.addEventListener('click', async () => {
      const notes = document.getElementById('student-notes').value;
      await API.updateStudent(student.id, { notes });
      App.showToast('Notes saved');
    });
  },

  showEditModal(student) {
    const modal = document.getElementById('confirm-modal');
    document.getElementById('confirm-title').textContent = 'Edit Student';
    document.getElementById('confirm-message').innerHTML = `
      <div class="form-group">
        <label class="form-label">Name</label>
        <input type="text" class="form-input" id="edit-name" value="${student.name}">
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Email</label>
          <input type="email" class="form-input" id="edit-email" value="${student.email || ''}">
        </div>
        <div class="form-group">
          <label class="form-label">Phone</label>
          <input type="text" class="form-input" id="edit-phone" value="${student.phone || ''}">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Next Session Date</label>
          <input type="date" class="form-input" id="edit-session-date" value="${student.next_session_date || ''}">
        </div>
        <div class="form-group">
          <label class="form-label">Session Type</label>
          <select class="form-select" id="edit-session-type">
            <option value="end-of-routine" ${student.next_session_type === 'end-of-routine' ? 'selected' : ''}>End of Routine</option>
            <option value="mid-week" ${student.next_session_type === 'mid-week' ? 'selected' : ''}>Mid-week</option>
          </select>
        </div>
      </div>
    `;
    const okBtn = document.getElementById('confirm-ok');
    okBtn.textContent = 'Save';
    okBtn.className = 'btn btn-primary';
    okBtn.onclick = async () => {
      await API.updateStudent(student.id, {
        name: document.getElementById('edit-name').value,
        email: document.getElementById('edit-email').value,
        phone: document.getElementById('edit-phone').value,
        next_session_date: document.getElementById('edit-session-date').value || null,
        next_session_type: document.getElementById('edit-session-type').value,
      });
      modal.classList.add('hidden');
      App.showToast('Student updated');
      StudentView.render(document.getElementById('view-container'), student.id);
    };
    modal.classList.remove('hidden');
  }
};
