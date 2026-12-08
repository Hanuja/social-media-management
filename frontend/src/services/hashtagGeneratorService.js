import { api } from './api'

// Algorithmic hashtag generator (no external LLM). Suggestions are recommendation
// scores, never measured popularity; trend status only comes from real collected posts.
export const hashtagGeneratorService = {
  generate: (data) => api.post('/api/hashtag-generator/generate', data),
  history: (params) => api.get('/api/hashtag-generator/history', { params }),
  historyItem: (id) => api.get('/api/hashtag-generator/history', { params: { id } }),
  deleteHistory: (id) => api.delete(`/api/hashtag-generator/history?id=${id}`),
  save: (data) => api.post('/api/hashtag-generator/save', data),
  collections: () => api.get('/api/hashtag-generator/collections'),
  deleteCollection: (id) => api.delete(`/api/hashtag-generator/collections?id=${id}`),
  copyCollection: (id) => api.post('/api/hashtag-generator/copy-collection', { collection_id: id }),
  sectors: () => api.get('/api/hashtag-generator/sectors'),
  platforms: () => api.get('/api/hashtag-generator/platforms'),
  languages: () => api.get('/api/hashtag-generator/languages'),
}