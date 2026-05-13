/* ─── API Client ─────────────────────────────────────────────── */
const API = {
  async request(method, url, body) {
    const opts = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(url, opts);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error || 'Request failed');
    }
    return res.json();
  },
  get: (url) => API.request('GET', url),
  post: (url, body) => API.request('POST', url, body),
  put: (url, body) => API.request('PUT', url, body),
  del: (url) => API.request('DELETE', url),

  // Students
  getStudents: () => API.get('/api/students'),
  getStudent: (id) => API.get(`/api/students/${id}`),
  createStudent: (data) => API.post('/api/students', data),
  updateStudent: (id, data) => API.put(`/api/students/${id}`, data),
  deleteStudent: (id) => API.del(`/api/students/${id}`),

  // Resources
  getResources: (sid) => API.get(`/api/students/${sid}/resources`),
  addResource: (sid, data) => API.post(`/api/students/${sid}/resources`, data),
  deleteResource: (id) => API.del(`/api/resources/${id}`),

  // Chapters
  getChapters: (sid) => API.get(`/api/students/${sid}/chapters`),
  addChapter: (sid, data) => API.post(`/api/students/${sid}/chapters`, data),
  updateChapter: (id, data) => API.put(`/api/chapters/${id}`, data),
  deleteChapter: (id) => API.del(`/api/chapters/${id}`),
  bulkAddChapters: (sid, chapters) => API.post(`/api/students/${sid}/chapters/bulk`, { chapters }),

  // Weak Chapters
  getWeakChapters: (sid) => API.get(`/api/students/${sid}/weak-chapters`),
  addWeakChapter: (sid, data) => API.post(`/api/students/${sid}/weak-chapters`, data),
  updateWeakChapter: (id, data) => API.put(`/api/weak-chapters/${id}`, data),
  deleteWeakChapter: (id) => API.del(`/api/weak-chapters/${id}`),

  // Routines
  getActiveRoutine: (sid) => API.get(`/api/students/${sid}/active-routine`),
  getRoutines: (sid) => API.get(`/api/students/${sid}/routines`),
  createRoutine: (sid, data) => API.post(`/api/students/${sid}/routines`, data),
  updateRoutine: (id, data) => API.put(`/api/routines/${id}`, data),
  deleteRoutine: (id) => API.del(`/api/routines/${id}`),
  duplicateRoutine: (id) => API.post(`/api/routines/${id}/duplicate`),

  // Routine Items
  addRoutineItem: (rid, data) => API.post(`/api/routines/${rid}/items`, data),
  updateRoutineItem: (id, data) => API.put(`/api/routine-items/${id}`, data),
  deleteRoutineItem: (id) => API.del(`/api/routine-items/${id}`),
  toggleRoutineItem: (id, isDone) => API.put(`/api/routine-items/${id}`, { is_done: isDone ? 1 : 0, done_at: isDone ? new Date().toISOString() : null }),

  // Sessions
  getSessions: (sid) => API.get(`/api/students/${sid}/sessions`),
  addSession: (sid, data) => API.post(`/api/students/${sid}/sessions`, data),
  updateSession: (id, data) => API.put(`/api/sessions/${id}`, data),
  deleteSession: (id) => API.del(`/api/sessions/${id}`),

  // Reminders
  getReminders: () => API.get('/api/reminders'),
  getDueReminders: () => API.get('/api/reminders/due'),
  addReminder: (data) => API.post('/api/reminders', data),
  dismissReminder: (id) => API.put(`/api/reminders/${id}/dismiss`),
  deleteReminder: (id) => API.del(`/api/reminders/${id}`),

  // Dashboard
  getStats: () => API.get('/api/dashboard/stats'),
  getTodayTasks: () => API.get('/api/dashboard/today-tasks'),

  // ICS Import
  async importICS(file) {
    const formData = new FormData();
    formData.append('icsFile', file);
    const res = await fetch('/api/import-ics', { method: 'POST', body: formData });
    if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
    return res.json();
  }
};
