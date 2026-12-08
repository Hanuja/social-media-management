import { api } from './api'

export const adminService = {
  list: () => api.get('/api/admins'),
  create: (data) => api.post('/api/admins', data),
  update: (id, data) => api.post('/api/admins/update', { id, ...data }),
  settings: () => api.get('/api/settings'),
  updateSettings: (data) => api.patch('/api/settings', data),
  activityLogs: (params) => api.get('/api/dashboard/activities', { params }),
}
