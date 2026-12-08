import { api } from './api'

// Real hashtag intelligence: collected-post extraction, trend classification, monitoring control.
export const hashtagService = {
  list: (params) => api.get('/api/hashtags', { params }),
  trending: (params) => api.get('/api/hashtags/trending', { params }),
  rising: (params) => api.get('/api/hashtags/rising', { params }),
  popular: (params) => api.get('/api/hashtags/popular', { params }),
  item: (params) => api.get('/api/hashtags/item', { params }),
  posts: (params) => api.get('/api/hashtags/posts', { params }),
  analytics: (params) => api.get('/api/hashtags/analytics', { params }),
  related: (params) => api.get('/api/hashtags/related', { params }),
  sectors: () => api.get('/api/hashtags/sectors'),
  correctSector: (hashtag, categoryId) => api.post('/api/hashtags/sectors', { hashtag, category_id: categoryId }),
  removeSectorCorrection: (hashtag, categoryId) => api.delete(`/api/hashtags/sectors?hashtag=${encodeURIComponent(hashtag)}&category_id=${categoryId}`),
  platforms: (params) => api.get('/api/hashtags/platforms', { params }),
  languages: (params) => api.get('/api/hashtags/languages', { params }),
  seeds: (params) => api.get('/api/hashtags/seeds', { params }),
  sync: () => api.post('/api/hashtags/sync'),
  monitoring: () => api.get('/api/hashtags/monitoring'),
  setMonitoring: (data) => api.post('/api/hashtags/monitoring', data),
  jobs: (params) => api.get('/api/monitoring/jobs', { params }),
  logs: (params) => api.get('/api/monitoring/logs', { params }),
}