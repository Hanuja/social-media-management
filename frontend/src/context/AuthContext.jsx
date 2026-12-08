import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { authService } from '../services/authService'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('pm_token')
    const admin = localStorage.getItem('pm_admin')
    if (token && admin) {
      try { setUser(JSON.parse(admin)) } catch { /* corrupted */ }
      authService.profile()
        .then((res) => {
          const merged = { ...JSON.parse(admin), ...res.data }
          localStorage.setItem('pm_admin', JSON.stringify(merged))
          setUser(merged)
        })
        .catch(() => {})
        .finally(() => setLoading(false))
    } else {
      setLoading(false)
    }
  }, [])

  const login = useCallback(async (email, password, remember = false) => {
    const res = await authService.login(email, password, remember)
    const { token, admin } = res.data
    localStorage.setItem('pm_token', token)
    localStorage.setItem('pm_admin', JSON.stringify(admin))
    setUser(admin)
    return admin
  }, [])

  const logout = useCallback(async () => {
    try { await authService.logout() } catch { /* token may already be invalid */ }
    localStorage.removeItem('pm_token')
    localStorage.removeItem('pm_admin')
    setUser(null)
  }, [])

  const refreshProfile = useCallback(async () => {
    const res = await authService.profile()
    setUser((u) => {
      const merged = { ...u, ...res.data }
      localStorage.setItem('pm_admin', JSON.stringify(merged))
      return merged
    })
    return res.data
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
