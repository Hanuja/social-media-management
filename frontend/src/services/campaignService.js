import { api } from './api'

export const campaignService = {
  list: (params) => api.get('/api/campaigns', { params }),
  create: (data) => api.post('/api/campaigns', data),
  update: (id, data) => api.post('/api/campaigns/update', { id, ...data }),
  remove: (id) => api.post('/api/campaigns/delete', { id }),
}
