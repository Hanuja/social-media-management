import { api } from './api'
import { dashboardService } from './dashboardService'

// Public monitoring feed (detected posts) + tracked keywords/hashtags.
export const monitoringService = {
  detectedPosts: (params) => dashboardService.recentPosts(params),
  keywords: (params) => api.get('/api/keywords', { params }),
  createKeyword: (data) => api.post('/api/keywords', data),
  updateKeyword: (id, data) => api.post('/api/keywords/update', { id, ...data }),
  deleteKeyword: (id) => api.post('/api/keywords/delete', { id }),
  syncStatus: () => api.get('/api/monitoring/activities'),
}
