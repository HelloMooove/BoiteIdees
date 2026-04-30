import { useState, useEffect, useRef } from 'react'
import { X, Loader2, Trophy, UserPlus } from 'lucide-react'
import AvatarPicker, { AvatarBubble } from './AvatarPicker.jsx'
import { isAirtableConfigured, loginOrRegister, fetchAllUsers } from '../lib/airtable.js'
import { getInitials } from '../lib/user.js'

export default function LoginModal({ open, onClose, onLogin }) {
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [avatar, setAvatar] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const [users, setUsers] = useState([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [activeField, setActiveField] = useState(null) // 'first' | 'last' | null

  const wrapperRef = useRef(null)

  // Charge la liste des users à l'ouverture
  useEffect(() => {
    if (!open) {
      setError(null)
      setLoading(false)
      setActiveField(null)
      return
    }
    if (!isAirtableConfigured) return
    let cancelled = false
    setUsersLoading(true)
    fetchAllUsers()
      .then(list => { if (!cancelled) setUsers(list) })
      .catch(err => console.error('Failed to fetch users', err))
      .finally(() => { if (!cancelled) setUsersLoading(false) })
    return () => { cancelled = true }
  }, [open])

  // Ferme la liste si on clique en dehors
  useEffect(() => {
    if (!activeField) return
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setActiveField(null)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [activeField])

  if (!open) return null

  const matches = (() => {
    const fn = firstName.trim().toLowerCase()
    const ln = lastName.trim().toLowerCase()
    let list = users
    if (activeField === 'first' && fn) {
      list = users.filter(u => u.first_name.toLowerCase().includes(fn))
    } else if (activeField === 'last' && ln) {
      list = users.filter(u => u.last_name.toLowerCase().includes(ln))
    }
    // Tri alphabétique sur prénom puis nom
    return [...list].sort((a, b) =>
      a.first_name.localeCompare(b.first_name) || a.last_name.localeCompare(b.last_name)
    )
  })()

  const exactMatch = users.find(u =>
    u.first_name.toLowerCase() === firstName.trim().toLowerCase() &&
    u.last_name.toLowerCase() === lastName.trim().toLowerCase()
  )

  const pickUser = (u) => {
    setFirstName(u.first_name)
    setLastName(u.last_name)
    if (u.avatar) setAvatar(u.avatar)
    setActiveField(null)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    const fn = firstName.trim()
    const ln = lastName.trim()
    if (!fn || !ln) {
      setError('Prénom et nom requis.')
      return
    }
    if (!isAirtableConfigured) {
      setError('Airtable non configuré (voir .env).')
      onLogin({ id: 'local-' + fn + '-' + ln, first_name: fn, last_name: ln, avatar, is_admin: false })
      return
    }
    setLoading(true)
    try {
      const user = await loginOrRegister(fn, ln, avatar)
      onLogin(user)
    } catch (err) {
      console.error(err)
      setError(err.message || 'Erreur de connexion')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl bg-gradient-to-b from-mk-sand to-mk-desert text-mk-dark shadow-2xl border-4 border-mk-gold p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Fermer"
          className="absolute top-3 right-3 p-1 rounded-full hover:bg-black/10"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-4">
          <Trophy className="w-6 h-6 text-mk-gold drop-shadow" />
          <h2 className="font-arcade text-xl uppercase">Rejoins la course</h2>
        </div>
        <p className="text-sm text-mk-dark/80 mb-4">
          Entre ton prénom et ton nom — clique dans un champ pour voir la liste.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div ref={wrapperRef} className="relative">
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs uppercase tracking-wider font-bold">Prénom</span>
                <input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  onFocus={() => setActiveField('first')}
                  placeholder="Marie"
                  autoComplete="off"
                  className="mt-1 w-full rounded-lg border-2 border-mk-dark/30 bg-white/90 px-3 py-2 outline-none focus:border-mk-dark"
                  required
                />
              </label>
              <label className="block">
                <span className="text-xs uppercase tracking-wider font-bold">Nom</span>
                <input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  onFocus={() => setActiveField('last')}
                  placeholder="Dupont"
                  autoComplete="off"
                  className="mt-1 w-full rounded-lg border-2 border-mk-dark/30 bg-white/90 px-3 py-2 outline-none focus:border-mk-dark"
                  required
                />
              </label>
            </div>

            {activeField && (
              <SuggestionList
                users={matches}
                loading={usersLoading}
                onPick={pickUser}
                hasInput={(activeField === 'first' && firstName.trim()) || (activeField === 'last' && lastName.trim())}
              />
            )}
          </div>

          {!exactMatch && (firstName.trim() || lastName.trim()) && users.length > 0 && (
            <div className="flex items-center gap-2 text-xs text-mk-dark/70 bg-white/40 rounded px-2 py-1.5">
              <UserPlus className="w-3.5 h-3.5" />
              <span>Nouveau profil — sera créé à la connexion.</span>
            </div>
          )}

          <div>
            <span className="text-xs uppercase tracking-wider font-bold">Avatar (optionnel)</span>
            <p className="text-[11px] text-mk-dark/70 mb-2">
              Ton avatar est public. Ton nom n'est visible que des admins.
            </p>
            <AvatarPicker value={avatar} onChange={setAvatar} size="sm" />
          </div>

          {error && (
            <div className="text-sm bg-red-100 border border-red-400 text-red-700 rounded px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-mk-dark text-mk-gold font-arcade uppercase tracking-wider py-3 rounded-xl hover:bg-mk-dark/90 disabled:opacity-60 flex items-center justify-center gap-2 border-b-4 border-black/40"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {loading ? 'Connexion…' : "C'est parti !"}
          </button>
        </form>
      </div>
    </div>
  )
}

function SuggestionList({ users, loading, onPick, hasInput }) {
  return (
    <div className="absolute left-0 right-0 mt-1 bg-white rounded-lg border-2 border-mk-dark/30 shadow-2xl max-h-56 overflow-y-auto z-10">
      {loading && (
        <div className="px-3 py-2 text-sm text-mk-dark/60 flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Chargement…
        </div>
      )}
      {!loading && users.length === 0 && (
        <div className="px-3 py-2 text-xs text-mk-dark/60 italic">
          {hasInput ? 'Aucun profil — tu vas en créer un nouveau ✨' : 'Aucun utilisateur enregistré pour l\'instant'}
        </div>
      )}
      {!loading && users.map(u => (
        <button
          type="button"
          key={u.id}
          onMouseDown={(e) => { e.preventDefault(); onPick(u) }}
          className="w-full text-left px-3 py-2 hover:bg-mk-gold/30 flex items-center gap-2 border-b border-mk-dark/5 last:border-b-0"
        >
          <AvatarBubble
            avatarId={u.avatar}
            initials={getInitials(u.first_name, u.last_name)}
            size="sm"
          />
          <span className="text-sm font-medium text-mk-dark">
            {u.first_name} <span className="font-normal opacity-70">{u.last_name}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
