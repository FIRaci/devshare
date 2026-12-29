/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { getToken, clearAuth } from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ds_user')) } catch { return null }
  })

  useEffect(() => {
    const handler = () => { localStorage.removeItem('ds_user'); setUser(null) }
    window.addEventListener('auth:expired', handler)
    return () => window.removeEventListener('auth:expired', handler)
  }, [])

  const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'

  // The localStorage snapshot is only written at login, so membership changes
  // made elsewhere (e.g. a moderator approving a join request) never reach it.
  // Resync from the server whenever the app boots or explicitly requested.
  const refreshUser = useCallback(async () => {
    const token = getToken()
    if (!token) return null
    try {
      const res = await fetch(`${API}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      if (res.status === 401 || res.status === 404) { clearAuth(); return null }
      if (!res.ok) return null
      const fresh = await res.json()
      localStorage.setItem('ds_user', JSON.stringify(fresh))
      setUser(fresh)
      return fresh
    } catch {
      return null
    }
  }, [API])

  useEffect(() => {
    let active = true
    // Deferred so the resync does not cascade synchronously on mount
    Promise.resolve().then(() => {
      if (active && getToken()) refreshUser()
    })
    return () => { active = false }
  }, [refreshUser])

  const login = async (identifier, password) => {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password })
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? 'Login failed')
    localStorage.setItem('ds_token', data.token)
    localStorage.setItem('ds_user', JSON.stringify(data.user))
    setUser(data.user)
    return data.user
  }

  const register = async (username, email, password) => {
    const res = await fetch(`${API}/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password })
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? 'Registration failed')
    localStorage.setItem('ds_token', data.token)
    localStorage.setItem('ds_user', JSON.stringify(data.user))
    setUser(data.user)
    return data.user
  }

  const logout = () => {
    localStorage.removeItem('ds_token')
    localStorage.removeItem('ds_user')
    setUser(null)
  }

  const updateUser = (newData) => {
    const next = { ...user, ...newData }
    localStorage.setItem('ds_user', JSON.stringify(next))
    setUser(next)
  }

  return (
    <AuthContext.Provider value={{ user, login, register, logout, updateUser, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)