import { api, uploadFile } from './api'

export const uploadService = {
  upload: (file, onProgress) => uploadFile(file, onProgress),
}

// Engagement endpoints — honest empty results where platform permissions
// do not expose the data.
export const engagementService = {
  comments: (params) => api.get('/api/comments', { params }),
  messages: (params) => api.get('/api/messages', { params }),
}
