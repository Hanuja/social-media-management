import { api } from './api'

export const authService = {
  login: (email, password, remember = false) =>
    api.post('/api/auth/login', { email, password, remember }),
  logout: () => api.post('/api/auth/logout'),
  profile: () => api.get('/api/auth/profile'),
  forgotPassword: (email) => api.post('/api/auth/forgot-password', { email }),
  resetPassword: (token, password, password_confirm) =>
    api.post('/api/auth/reset-password', { token, password, password_confirm }),
  updateProfile: (data) => api.patch('/api/auth/update-profile', data),
}
