import { api } from './api'

// Detected Posts management: feed, stats, review workflow, related content, detection runs.
export const detectedPostService = {
  list: (params) => api.get('/api/detected-posts', { params }),
  stats: (params) => api.get('/api/detected-posts/stats', { params }),
  filters: () => api.get('/api/detected-posts/filters'),
  item: (id) => api.get(`/api/detected-posts/${id}`),
  related: (id, params) => api.get(`/api/detected-posts/${id}/related`, { params }),
  updateStatus: (id, status) => api.post(`/api/detected-posts/${id}/status`, { status }),
  addNote: (id, note) => api.post(`/api/detected-posts/${id}/notes`, { note }),
  sync: () => api.post('/api/detected-posts/sync'),
  jobs: (params) => api.get('/api/detected-posts/jobs', { params }),
}