import { api } from './api'

// Issues Overview: district distribution, category timelines, analytics and official updates.
export const issuesService = {
  overview: (params) => api.get('/api/issues/overview', { params }),
  categories: (params) => api.get('/api/issues/categories', { params }),
  trending: (params) => api.get('/api/issues/trending', { params }),
  category: (params) => api.get('/api/issues/category', { params }),
  posts: (params) => api.get('/api/issues/posts', { params }),
  timeline: (params) => api.get('/api/issues/timeline', { params }),
  districts: (params) => api.get('/api/issues/districts', { params }),
  analytics: (params) => api.get('/api/issues/analytics', { params }),
  meetings: (params) => api.get('/api/issues/meetings', { params }),
  governmentUpdates: (params) => api.get('/api/issues/government-updates', { params }),
  createGovernmentUpdate: (data) => api.post('/api/issues/government-updates', data),
  deleteGovernmentUpdate: (id) => api.delete(`/api/issues/government-updates?id=${id}`),
}