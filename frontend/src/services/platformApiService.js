// Platform API Settings API Service

import { api } from './api'

export const platformApiService = {
  // Overview
  getOverview: () => {
    return api.get('/api/platform-api/overview')
  },

  // Platforms
  getPlatforms: () => {
    return api.get('/api/platform-api/platforms')
  },

  // Connections
  getConnections: (filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/platform-api/connections?${params}`)
  },

  getConnectionDetails: (connectionId) => {
    return api.get(`/api/platform-api/connections/${connectionId}`)
  },

  disconnectConnection: (connectionId) => {
    return api.post(`/api/platform-api/connections/${connectionId}/disconnect`)
  },

  reconnectConnection: (connectionId) => {
    return api.post(`/api/platform-api/connections/${connectionId}/reconnect`)
  },

  // Authentication
  getAuthenticationStatus: (connectionId) => {
    return api.get(`/api/platform-api/connections/${connectionId}/authentication`)
  },

  refreshToken: (connectionId) => {
    return api.post(`/api/platform-api/connections/${connectionId}/refresh`)
  },

  // Permissions
  getPermissions: (connectionId) => {
    return api.get(`/api/platform-api/connections/${connectionId}/permissions`)
  },

  recheckPermissions: (connectionId) => {
    return api.post(`/api/platform-api/connections/${connectionId}/permissions/recheck`)
  },

  // Capabilities
  getCapabilities: (connectionId) => {
    return api.get(`/api/platform-api/connections/${connectionId}/capabilities`)
  },

  verifyCapabilities: (connectionId) => {
    return api.post(`/api/platform-api/connections/${connectionId}/capabilities/verify`)
  },

  // Health
  getOverallHealth: () => {
    return api.get('/api/platform-api/health')
  },

  getConnectionHealth: (connectionId) => {
    return api.get(`/api/platform-api/connections/${connectionId}/health`)
  },

  testConnection: (connectionId) => {
    return api.post(`/api/platform-api/connections/${connectionId}/test`)
  },

  // Sync
  getSyncOverview: () => {
    return api.get('/api/platform-api/sync')
  },

  triggerSync: (connectionId, dataCategory) => {
    return api.post(`/api/platform-api/connections/${connectionId}/sync`, { data_category: dataCategory })
  },

  retrySync: (jobId) => {
    return api.post(`/api/platform-api/sync/${jobId}/retry`)
  },

  getSyncHistory: (filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/platform-api/sync/history?${params}`)
  },

  // Errors
  getErrors: (filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/platform-api/errors?${params}`)
  },

  getErrorDetails: (errorId) => {
    return api.get(`/api/platform-api/errors/${errorId}`)
  },

  // Audit Logs
  getAuditLogs: (filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/platform-api/audit-logs?${params}`)
  },

  // Notifications
  getNotifications: (filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/platform-api/notifications?${params}`)
  },

  markNotificationAsRead: (notificationId) => {
    return api.patch(`/api/platform-api/notifications/${notificationId}/read`)
  }
}
