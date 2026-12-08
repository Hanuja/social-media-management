import { api } from './api'

const dash = '/api/dashboard'

export const dashboardService = {
  overview: (params) => api.get(`${dash}/overview`, { params }),
  kpis: (params) => api.get(`${dash}/kpis`, { params }),
  statistics: (params) => api.get(`${dash}/statistics`, { params }),
  platforms: (params) => api.get(`${dash}/platforms`, { params }),
  analytics: (params) => api.get(`${dash}/analytics`, { params }),
  recentPosts: (params) => api.get(`${dash}/recent-posts`, { params }),
  upcomingPosts: (params) => api.get(`${dash}/upcoming-posts`, { params }),
  leaders: (params) => api.get(`${dash}/leaders`, { params }),
  keywords: () => api.get(`${dash}/keywords`),
  contentStats: (params) => api.get(`${dash}/content-stats`, { params }),
  notifications: (params) => api.get(`${dash}/notifications`, { params }),
  activities: (params) => api.get('/api/activities/recent', { params }),
}
