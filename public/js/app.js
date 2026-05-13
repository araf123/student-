/* ─── App Router & Init ──────────────────────────────────────── */
const App = {
  currentView: 'dashboard',
  currentStudentId: null,

  init() {
    // Sidebar toggle
    document.getElementById('nav-toggle')?.addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('collapsed');
      document.getElementById('main-content').classList.toggle('expanded');
    });

    // Nav items
    document.querySelectorAll('.nav-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        App.navigate(item.dataset.view);
      });
    });

    // Import modal
    const importBtn = document.getElementById('import-btn');
    const importModal = document.getElementById('import-modal');
    importBtn?.addEventListener('click', () => importModal?.classList.remove('hidden'));

    // Modal close buttons
    document.querySelectorAll('.modal-backdrop, .modal-close').forEach(el => {
      el.addEventListener('click', (e) => {
        e.target.closest('.modal')?.classList.add('hidden');
      });
    });

    // Confirm modal cancel
    document.getElementById('confirm-cancel')?.addEventListener('click', () => {
      document.getElementById('confirm-modal')?.classList.add('hidden');
    });

    // Drop zone
    const dropZone = document.getElementById('drop-zone');
    const fileInput = document.getElementById('ics-file-input');

    if (dropZone) {
      dropZone.addEventListener('click', () => fileInput?.click());
      dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); });
      dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
      dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
        const file = e.dataTransfer.files[0];
        if (file) App.handleICSImport(file);
      });
    }

    fileInput?.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) App.handleICSImport(file);
    });

    // Reminder badge click
    document.getElementById('reminder-badge')?.addEventListener('click', () => {
      App.navigate('reminders');
    });

    // Request notification permission
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }

    // Check reminders periodically
    RemindersView.checkDueReminders();
    setInterval(() => RemindersView.checkDueReminders(), 60000);

    // Toast container
    if (!document.querySelector('.toast-container')) {
      const tc = document.createElement('div');
      tc.className = 'toast-container';
      document.body.appendChild(tc);
    }

    // Initial render
    App.navigate('dashboard');
  },

  navigate(view, studentId) {
    App.currentView = view;
    const container = document.getElementById('view-container');

    // Update nav active state
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    const navItem = document.querySelector(`.nav-item[data-view="${view}"]`);
    if (navItem) navItem.classList.add('active');

    switch (view) {
      case 'dashboard':
        Dashboard.render(container);
        break;
      case 'student':
        App.currentStudentId = studentId;
        StudentView.render(container, studentId);
        break;
      case 'reminders':
        RemindersView.render(container);
        break;
      default:
        Dashboard.render(container);
    }
  },

  async handleICSImport(file) {
    const status = document.getElementById('import-status');
    status.classList.remove('hidden', 'success', 'error');
    status.textContent = 'Importing...';

    try {
      const result = await API.importICS(file);
      status.classList.add('success');
      status.textContent = `✓ Imported ${result.eventsImported} events for "${result.student.name}". Next session: ${result.nextSessionDate || 'N/A'}`;
      // Refresh dashboard if on it
      if (App.currentView === 'dashboard') {
        setTimeout(() => Dashboard.render(document.getElementById('view-container')), 1000);
      }
    } catch (err) {
      status.classList.add('error');
      status.textContent = `✕ Import failed: ${err.message}`;
    }
  },

  showToast(message, type = 'success') {
    const tc = document.querySelector('.toast-container');
    if (!tc) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    tc.appendChild(toast);
    setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 200); }, 3000);
  },

  confirm(title, message, onConfirm) {
    const modal = document.getElementById('confirm-modal');
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-message').textContent = message;
    const okBtn = document.getElementById('confirm-ok');
    okBtn.textContent = 'Confirm';
    okBtn.className = 'btn btn-danger';
    okBtn.onclick = async () => {
      modal.classList.add('hidden');
      await onConfirm();
    };
    modal.classList.remove('hidden');
  }
};

// Boot
document.addEventListener('DOMContentLoaded', App.init);
