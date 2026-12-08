// Leadership Performance Analytics API Service

import { api } from './api'

export const leadershipPerformanceService = {
  // Overview
  getOverview: (filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/leadership-performance/overview?${params}`)
  },

  // Leaders
  getLeaders: (filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/leadership-performance/leaders?${params}`)
  },

  getLeaderDetails: (leaderId, filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/leadership-performance/leaders/${leaderId}?${params}`)
  },

  getLeaderEngagement: (leaderId, filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/leadership-performance/leaders/${leaderId}/engagement?${params}`)
  },

  getLeaderMentions: (leaderId, filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/leadership-performance/leaders/${leaderId}/mentions?${params}`)
  },

  getLeaderSentiment: (leaderId, filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/leadership-performance/leaders/${leaderId}/sentiment?${params}`)
  },

  // Provinces
  getProvinces: () => {
    return api.get('/api/leadership-performance/provinces')
  },

  getProvinceDetails: (provinceId, filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/leadership-performance/provinces/${provinceId}?${params}`)
  },

  // Districts
  getDistricts: (filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/leadership-performance/districts?${params}`)
  },

  getDistrictDetails: (districtId, filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/leadership-performance/districts/${districtId}?${params}`)
  },

  // Comparison
  compareLeaders: (leaderIds, filters = {}) => {
    const params = new URLSearchParams()
    params.append('leader_ids', leaderIds.join(','))
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/leadership-performance/compare?${params}`)
  },

  // Reports
  getReports: (filters = {}) => {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, value)
      }
    })
    return api.get(`/api/leadership-performance/reports?${params}`)
  },

  getReportDetails: (reportId) => {
    return api.get(`/api/leadership-performance/reports/${reportId}`)
  },

  generateReport: (reportData) => {
    return api.post('/api/leadership-performance/reports/generate', reportData)
  },

  // Sentiment Review
  reviewSentiment: (sentimentId, reviewData) => {
    return api.post(`/api/leadership-performance/sentiment/${sentimentId}/review`, reviewData)
  }
}
