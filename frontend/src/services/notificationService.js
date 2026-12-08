import { api } from './api'

export const notificationService = {
  list: (params) => api.get('/api/notifications/list', { params }),
  dashboard: (params) => api.get('/api/dashboard/notifications', { params }),
  markRead: (payload) => api.patch('/api/notifications/mark-read', payload),
  markAllRead: () => api.patch('/api/notifications/mark-all-read'),
}
