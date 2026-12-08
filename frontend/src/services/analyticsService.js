import { api } from './api'
import { dashboardService } from './dashboardService'

export const analyticsService = {
  overview: (params) => dashboardService.analytics(params),
  statistics: (params) => dashboardService.statistics(params),
  contentStats: (params) => dashboardService.contentStats(params),
  platforms: (params) => dashboardService.platforms(params),
  audienceGrowth: (params) => api.get('/api/analytics/audience-growth', { params }),
  engagement: (params) => api.get('/api/analytics/engagement', { params }),
  activeTimes: (params) => api.get('/api/analytics/active-times', { params }),
  ageDistribution: (params) => api.get('/api/analytics/age-distribution', { params }),
  countries: (params) => api.get('/api/analytics/countries', { params }),
  platformComparison: (params) => api.get('/api/analytics/platform-comparison', { params }),
  topPosts: (params) => api.get('/api/analytics/top-posts', { params }),
  postTimeline: (id) => api.get('/api/analytics/post-timeline', { params: { id } }),
  reports: (params) => api.get('/api/analytics/reports', { params }),
  roles: () => api.get('/api/roles'),
  monitoringActivities: (params) => api.get('/api/monitoring/activities', { params }),
  syncLogs: (params) => api.get('/api/sync-logs', { params }),
}

export function exportCsv(filename, rows) {
  if (!rows?.length) return
  const headers = Object.keys(rows[0])
  const escape = (v) => {
    const text = String(v ?? '')
    const safe = typeof v === 'string' && /^(?:\s*[=+@-]|[\t\r\n])/.test(text) ? `'${text}` : text
    return `"${safe.replace(/"/g, '""')}"`
  }
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
