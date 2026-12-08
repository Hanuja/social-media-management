import { api } from './api'

function queue(path) {
  return {
    list: (params, signal) => api.get(path, { params, signal }).then((response) => response.data),
    setStatus: (id, status) => api.patch(`${path}/${id}`, { status }).then((response) => response.data),
    importCsv: (accountId, csv) => api.post(`${path}/import`, { account_id: accountId, csv }).then((response) => response.data),
  }
}

export const engagementService = {
  comments: queue('/api/comments'),
  messages: queue('/api/messages'),
}
