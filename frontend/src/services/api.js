// Centralized Axios instance for the Core PHP REST API.
// - JSON in/out, JWT Bearer auth, consistent error normalization.
// - 401 responses clear the session and redirect to /login.

import axios from 'axios'

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')

export function mediaUrl(url) {
  if (!url) return ''
  return url.startsWith('/api/uploads/media?') ? `${API_BASE}${url}` : url
}

export const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  timeout: 30000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('pm_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => res.data, // unwrap { success, message, data } -> callers get payload
  (error) => {
    const status = error.response?.status
    const payload = error.response?.data
    const message =
      payload?.message ||
      (status === 401 ? 'Session expired. Please sign in again.' : 'Request failed')

    if (status === 401 && !error.config?.url?.includes('/auth/login')) {
      localStorage.removeItem('pm_token')
      localStorage.removeItem('pm_admin')
      if (window.location.pathname !== '/login') window.location.href = '/login'
    }

    const err = new Error(message)
    err.status = status
    err.errors = payload?.errors
    err.payload = payload
    return Promise.reject(err)
  },
)

// Convenience: multipart upload (no JSON content-type).
export function uploadFile(file, onProgress) {
  const token = localStorage.getItem('pm_token')
  const form = new FormData()
  form.append('file', file)
  return axios
    .post(`${API_BASE}/api/uploads`, form, {
      headers: {
        'Content-Type': 'multipart/form-data',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      onUploadProgress: onProgress,
      timeout: 120000,
    })
    .then((r) => r.data)
}
