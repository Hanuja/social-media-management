import { api } from './api'

// Trending intelligence: issue categories, hashtags, keywords — all derived from collected posts.
export const trendingService = {
  overview: (params) => api.get('/api/trending/overview', { params }),
  hashtags: (params) => api.get('/api/trending/hashtags', { params }),
  hashtag: (params) => api.get('/api/trending/hashtag', { params }),
  keywords: (params) => api.get('/api/trending/keywords', { params }),
  keyword: (params) => api.get('/api/trending/keyword', { params }),
  categories: (params) => api.get('/api/trending/categories', { params }),
  category: (params) => api.get('/api/trending/category', { params }),
  generate: (data) => api.post('/api/trending/generate', data),
  meetings: (params) => api.get('/api/trending/meetings', { params }),
  createMeeting: (data) => api.post('/api/trending/meetings', data),
}