import { api } from './api'

export const settingsService = {
  get: () => api.get('/api/settings'),
  update: (data) => api.patch('/api/settings', data),
  activity: async (params) => {
    const response = await api.get('/api/activities/recent', { params })
    return { ...response, data: { ...response.data, items: response.data.items.map((item) => ({ ...item, details: item.description })) } }
  },
}
