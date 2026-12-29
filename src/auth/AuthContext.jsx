import { useEffect, useState } from 'react'
import { authApi, tokenStorage } from '../services/api'
import { AuthContext } from './context'

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(tokenStorage.get()))

  useEffect(() => {
    let mounted = true
    const expired = () => { if (mounted) setAdmin(null) }
    window.addEventListener('smartface:auth-expired', expired)
    const token = tokenStorage.get()
    if (!token) return () => { mounted = false; window.removeEventListener('smartface:auth-expired', expired) }
    authApi.me().then(({ admin: currentAdmin }) => { if (mounted) setAdmin(currentAdmin) })
      .catch(() => { tokenStorage.clear(); if (mounted) setAdmin(null) })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false; window.removeEventListener('smartface:auth-expired', expired) }
  }, [])

  const login = async (email, password) => {
    const result = await authApi.login(email, password)
    tokenStorage.set(result.token)
    setAdmin(result.admin)
    return result.admin
  }
  const logout = () => { tokenStorage.clear(); setAdmin(null) }

  return <AuthContext.Provider value={{ admin, loading, login, logout }}>{children}</AuthContext.Provider>
}
