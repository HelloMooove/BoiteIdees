import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useState, useEffect, useCallback } from 'react'
import NavBar from './components/NavBar.jsx'
import LoginModal from './components/LoginModal.jsx'
import Leaderboard from './pages/Leaderboard.jsx'
import Vote from './pages/Vote.jsx'
import Submit from './pages/Submit.jsx'
import Admin from './pages/Admin.jsx'
import { getStoredUser, storeUser, clearUser } from './lib/user.js'

export default function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const isHome = location.pathname === '/'
  const [user, setUser] = useState(() => getStoredUser())
  const [loginOpen, setLoginOpen] = useState(false)
  const [loginIntent, setLoginIntent] = useState(null) // { redirectTo: '/vote' }

  useEffect(() => {
    const handler = () => setUser(getStoredUser())
    window.addEventListener('mk_user_changed', handler)
    return () => window.removeEventListener('mk_user_changed', handler)
  }, [])

  const handleLogin = useCallback((u) => {
    storeUser(u)
    setUser(u)
    setLoginOpen(false)
    if (loginIntent?.redirectTo) {
      navigate(loginIntent.redirectTo)
    }
    setLoginIntent(null)
  }, [loginIntent, navigate])

  const handleLogout = useCallback(() => {
    clearUser()
    setUser(null)
  }, [])

  const requireAuth = useCallback((redirectTo) => {
    if (user) {
      navigate(redirectTo)
    } else {
      setLoginIntent({ redirectTo })
      setLoginOpen(true)
    }
  }, [user, navigate])

  return (
    <div className="min-h-screen flex flex-col">
      <NavBar
        user={user}
        onLogout={handleLogout}
        onRequireAuth={requireAuth}
      />
      <main className={`flex-1 ${isHome ? 'pb-16' : ''}`}>
        <Routes>
          <Route path="/" element={<Leaderboard user={user} />} />
          <Route path="/vote" element={
            <Vote user={user} onNeedAuth={() => { setLoginIntent({ redirectTo: '/vote' }); setLoginOpen(true) }} />
          } />
          <Route path="/submit" element={
            <Submit user={user} onNeedAuth={() => { setLoginIntent({ redirectTo: '/submit' }); setLoginOpen(true) }} />
          } />
          <Route path="/admin" element={
            user?.is_admin ? <Admin /> : <Navigate to="/" replace />
          } />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <LoginModal
        open={loginOpen}
        onClose={() => {
          // Si on a ouvert la modale parce qu'on était sur une route protégée,
          // fermer la modale = renoncer à se connecter → on rentre à la home.
          if (loginIntent && location.pathname === loginIntent.redirectTo) {
            navigate('/')
          }
          setLoginOpen(false)
          setLoginIntent(null)
        }}
        onLogin={handleLogin}
      />
      {/* Petite route Mario Kart — uniquement sur la home */}
      {isHome && (
        <div className="mk-road" aria-hidden="true">
          <div className="mk-kart mk-kart--slow">🚗</div>
          <div className="mk-kart">🏎️</div>
        </div>
      )}
    </div>
  )
}
