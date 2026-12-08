import { api } from './api'

export const leaderService = {
  list: (params) => api.get('/api/leaders', { params }),
  show: (id) => api.get('/api/leaders/show', { params: { id } }),
  create: (data) => api.post('/api/leaders', data),
  update: (id, data) => api.post('/api/leaders/update', { id, ...data }),
  remove: (id) => api.post('/api/leaders/delete', { id }),
}
