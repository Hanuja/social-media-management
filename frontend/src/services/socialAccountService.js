import { api } from './api'

const base = '/api/social-accounts'

export const oauthStateKey = (platform) => `social-oauth:${platform}`

export const socialAccountService = {
  list: (params) => api.get(base, { params }),
  directory: () => api.get('/api/social/accounts'),
  connect: ({ platform, account_id }) => api.post(`/api/social/connect/${encodeURIComponent(platform)}`, { account_id }),
  complete: (data) => api.post(`${base}/callback`, data, { timeout: 60000 }),
  selectFacebookPages: (selection, page_ids) => api.post(`${base}/facebook-selection`, { selection, page_ids }),
  detail: (id) => api.get(`/api/social/accounts/${id}`),
  logs: (id, page) => api.get(`/api/social/accounts/${id}/sync-logs`, { params: { page, limit: 8 } }),
  disconnect: (id) => api.delete(`/api/social/accounts/${id}`),
  sync: (id) => api.post(`/api/social/accounts/${id}/sync`, {}, { timeout: 45000 }),
  syncAll: (after) => api.post('/api/social/accounts/sync-all', { after }, { timeout: 45000 }),
}
