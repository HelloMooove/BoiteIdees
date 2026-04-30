import { useEffect, useMemo, useState } from 'react'
import { Loader2, Trash2, Shield, RefreshCw, Camera, CheckCircle2, Circle, Clock, Pencil, Play, Check, Hourglass, Eye } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { fr } from 'date-fns/locale'
import {
  isAirtableConfigured,
  fetchIdeasWithAuthors,
  fetchAllVotes,
  fetchAllUsers,
  deleteIdea,
  createSnapshot,
  computeLastVotedByUser
} from '../lib/airtable.js'
import { computeRankedIdeas, scoreFromVotes, startOfWeekMonday, startOfMonth, formatReleaseDate } from '../lib/scores.js'
import { AvatarBubble } from '../components/AvatarPicker.jsx'
import IdeaEditModal from '../components/IdeaEditModal.jsx'
import { getInitials } from '../lib/user.js'

export default function Admin() {
  const [ideas, setIdeas] = useState([])
  const [votes, setVotes] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)
  const [snapshotting, setSnapshotting] = useState(false)
  const [snapshotMsg, setSnapshotMsg] = useState(null)
  const [submissionFilter, setSubmissionFilter] = useState('all') // 'all' | 'month' | 'week'
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'active' | 'in_progress' | 'completed' | 'unreleased'
  const [editingIdea, setEditingIdea] = useState(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      if (!isAirtableConfigured) {
        setIdeas([]); setVotes([]); setUsers([]); setLoading(false)
        return
      }
      try {
        const [ideasData, votesData, usersData] = await Promise.all([
          fetchIdeasWithAuthors(),
          fetchAllVotes(),
          fetchAllUsers()
        ])
        if (cancelled) return
        setIdeas(ideasData)
        setVotes(votesData)
        setUsers(usersData)
      } catch (err) {
        console.error(err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [refreshKey])

  // Classement live (uniquement idées visibles) — sert au snapshot
  const ranked = useMemo(() => computeRankedIdeas(ideas, votes), [ideas, votes])

  // Pour la table admin, on enrichit TOUTES les idées avec leur score (sans filtrer)
  const allIdeasWithScore = useMemo(() => {
    const votesByIdea = new Map()
    votes.forEach(v => {
      if (!v.idea_id) return
      if (!votesByIdea.has(v.idea_id)) votesByIdea.set(v.idea_id, [])
      votesByIdea.get(v.idea_id).push(v)
    })
    const now = new Date()
    return ideas.map(i => {
      const released = !i.release_date || new Date(i.release_date) <= now
      return {
        ...i,
        score: scoreFromVotes(votesByIdea.get(i.id) || []),
        _released: released
      }
    }).sort((a, b) => b.score - a.score || (a.task || '').localeCompare(b.task || ''))
  }, [ideas, votes])

  const filteredIdeas = useMemo(() => {
    if (statusFilter === 'all') return allIdeasWithScore
    if (statusFilter === 'unreleased') return allIdeasWithScore.filter(i => !i._released)
    return allIdeasWithScore.filter(i => (i.status || 'active') === statusFilter && i._released)
  }, [allIdeasWithScore, statusFilter])

  const counts = useMemo(() => {
    const c = { all: 0, active: 0, in_progress: 0, completed: 0, unreleased: 0 }
    allIdeasWithScore.forEach(i => {
      c.all++
      if (!i._released) c.unreleased++
      else c[i.status || 'active']++
    })
    return c
  }, [allIdeasWithScore])

  const handleDelete = async (id) => {
    if (!confirm('Supprimer définitivement cette idée et tous ses votes ?')) return
    try {
      await deleteIdea(id)
      setRefreshKey(k => k + 1)
    } catch (err) {
      alert('Erreur : ' + err.message)
    }
  }

  const handleSnapshot = async () => {
    if (!confirm('Créer un snapshot du classement actuel ?\n\nLes flèches du leaderboard se calculeront ensuite par rapport à ce snapshot.')) return
    setSnapshotting(true)
    setSnapshotMsg(null)
    try {
      const entries = ranked.map(i => ({ ideaId: i.id, rank: i.rank, score: i.score }))
      await createSnapshot(entries)
      setSnapshotMsg(`✓ Snapshot créé pour ${entries.length} idée(s)`)
    } catch (err) {
      console.error(err)
      setSnapshotMsg('Erreur : ' + err.message)
    } finally {
      setSnapshotting(false)
      setTimeout(() => setSnapshotMsg(null), 4000)
    }
  }

  // Section B — votes par user
  const votesByUser = useMemo(() => {
    const map = new Map()
    users.forEach(u => map.set(u.id, []))
    votes.forEach(v => {
      if (v.user_id && map.has(v.user_id)) map.get(v.user_id).push(v)
    })
    return map
  }, [users, votes])

  // Dernière activité de vote — calculée à partir du max(votes.updated_at) par user
  const lastVotedByUser = useMemo(() => computeLastVotedByUser(votes), [votes])

  // Section C — soumissions par user, filtrées
  const submissionThreshold = useMemo(() => {
    if (submissionFilter === 'week') return startOfWeekMonday()
    if (submissionFilter === 'month') return startOfMonth()
    return null
  }, [submissionFilter])

  const ideasByAuthor = useMemo(() => {
    const map = new Map()
    users.forEach(u => map.set(u.id, []))
    ideas.forEach(i => {
      const aid = i.author?.id
      if (!aid || !map.has(aid)) return
      if (submissionThreshold && new Date(i.created_at) < submissionThreshold) return
      map.get(aid).push(i)
    })
    return map
  }, [users, ideas, submissionThreshold])

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Shield className="w-7 h-7 text-mk-gold" />
          <h1 className="font-arcade text-3xl uppercase tracking-wider text-mk-gold drop-shadow-[0_2px_0_rgba(0,0,0,0.5)]">
            Console admin
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {snapshotMsg && <span className="text-xs text-orange-100">{snapshotMsg}</span>}
          <button
            onClick={handleSnapshot}
            disabled={snapshotting || ranked.length === 0}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-mk-gold/20 hover:bg-mk-gold/40 text-mk-gold text-sm border border-mk-gold/40 disabled:opacity-50"
            title="Crée un snapshot des rangs actuels (sert de référence pour les flèches du leaderboard)"
          >
            {snapshotting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
            Créer snapshot
          </button>
          <button
            onClick={() => setRefreshKey(k => k + 1)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-orange-100 text-sm"
          >
            <RefreshCw className="w-4 h-4" /> Rafraîchir
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-orange-100/90">
          <Loader2 className="w-4 h-4 animate-spin" /> Chargement…
        </div>
      ) : (
        <div className="space-y-8">

          {/* ──── Section A : Idées ──── */}
          <Section
            title={`Idées (${filteredIdeas.length})`}
            actions={
              <div className="flex flex-wrap gap-1 text-xs">
                <FilterButton active={statusFilter === 'all'} onClick={() => setStatusFilter('all')}>Toutes ({counts.all})</FilterButton>
                <FilterButton active={statusFilter === 'active'} onClick={() => setStatusFilter('active')}>Actives ({counts.active})</FilterButton>
                <FilterButton active={statusFilter === 'in_progress'} onClick={() => setStatusFilter('in_progress')}>En cours ({counts.in_progress})</FilterButton>
                <FilterButton active={statusFilter === 'completed'} onClick={() => setStatusFilter('completed')}>Terminées ({counts.completed})</FilterButton>
                <FilterButton active={statusFilter === 'unreleased'} onClick={() => setStatusFilter('unreleased')}>À publier ({counts.unreleased})</FilterButton>
              </div>
            }
          >
            <Table>
              <thead>
                <tr>
                  <Th>Tâche</Th>
                  <Th>Auteur</Th>
                  <Th>Statut</Th>
                  <Th align="right">Score</Th>
                  <Th>Publication</Th>
                  <Th></Th>
                </tr>
              </thead>
              <tbody>
                {filteredIdeas.length === 0 && (
                  <tr><td colSpan={6} className="text-center text-orange-100/70 italic py-6">Aucune idée.</td></tr>
                )}
                {filteredIdeas.map(i => (
                  <tr key={i.id} className="border-t border-white/10 hover:bg-white/5">
                    <Td className="font-bold text-orange-50">{i.task}</Td>
                    <Td>{i.author ? `${i.author.first_name || ''} ${i.author.last_name || ''}`.trim() : <em className="opacity-60">Anonyme</em>}</Td>
                    <Td><StatusBadge status={i.status || 'active'} released={i._released} /></Td>
                    <Td align="right" className="font-bold tabular-nums">{i.score}</Td>
                    <Td className="text-xs">
                      {i.release_date
                        ? <span className={i._released ? 'opacity-70' : 'text-mk-gold'}>{formatReleaseDate(i.release_date)}</span>
                        : <span className="opacity-50 italic">—</span>}
                    </Td>
                    <Td>
                      <div className="flex gap-1">
                        <button
                          onClick={() => setEditingIdea(i)}
                          className="p-1.5 rounded text-orange-100 hover:bg-white/15"
                          aria-label="Modifier" title="Modifier"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(i.id)}
                          className="p-1.5 rounded text-red-300 hover:bg-red-500/20"
                          aria-label="Supprimer" title="Supprimer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Section>

          {/* ──── Section B : Suivi des votes ──── */}
          <Section title={`Suivi des votes (${users.length} utilisateur·rice·s)`}>
            <Table>
              <thead>
                <tr>
                  <Th>Utilisateur</Th>
                  <Th align="right">Slots remplis</Th>
                  <Th>Dernière modif</Th>
                  <Th>Statut</Th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 && (
                  <tr><td colSpan={4} className="text-center text-orange-100/70 italic py-6">Aucun utilisateur.</td></tr>
                )}
                {[...users]
                  .sort((a, b) => (votesByUser.get(b.id)?.length || 0) - (votesByUser.get(a.id)?.length || 0))
                  .map(u => {
                    const userVotes = votesByUser.get(u.id) || []
                    const slotsCount = userVotes.length
                    const hasVoted = slotsCount > 0
                    const lastVoted = lastVotedByUser.get(u.id)
                    return (
                      <tr key={u.id} className="border-t border-white/10 hover:bg-white/5">
                        <Td>
                          <div className="flex items-center gap-2">
                            <AvatarBubble avatarId={u.avatar} initials={getInitials(u.first_name, u.last_name)} size="sm" />
                            <span>{u.first_name} {u.last_name}</span>
                          </div>
                        </Td>
                        <Td align="right" className="tabular-nums">
                          <SlotsBadge count={slotsCount} />
                        </Td>
                        <Td>
                          {lastVoted ? (
                            <span className="inline-flex items-center gap-1.5 text-orange-100/80">
                              <Clock className="w-3.5 h-3.5" />
                              il y a {formatDistanceToNow(new Date(lastVoted), { locale: fr })}
                            </span>
                          ) : (
                            <em className="opacity-60">Jamais</em>
                          )}
                        </Td>
                        <Td>
                          {hasVoted ? (
                            <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
                              <CheckCircle2 className="w-3 h-3" /> A voté
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-orange-500/20 text-orange-200 border border-orange-400/40">
                              <Circle className="w-3 h-3" /> Aucun vote
                            </span>
                          )}
                        </Td>
                      </tr>
                    )
                  })}
              </tbody>
            </Table>
          </Section>

          {/* ──── Section C : Suivi des soumissions ──── */}
          <Section
            title={`Suivi des soumissions`}
            actions={
              <div className="flex gap-1 text-xs">
                <FilterButton active={submissionFilter === 'all'} onClick={() => setSubmissionFilter('all')}>Toujours</FilterButton>
                <FilterButton active={submissionFilter === 'month'} onClick={() => setSubmissionFilter('month')}>Ce mois</FilterButton>
                <FilterButton active={submissionFilter === 'week'} onClick={() => setSubmissionFilter('week')}>Cette semaine</FilterButton>
              </div>
            }
          >
            <Table>
              <thead>
                <tr>
                  <Th>Utilisateur</Th>
                  <Th align="right">Idées soumises</Th>
                  <Th>Statut</Th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 && (
                  <tr><td colSpan={3} className="text-center text-orange-100/70 italic py-6">Aucun utilisateur.</td></tr>
                )}
                {[...users]
                  .sort((a, b) => (ideasByAuthor.get(b.id)?.length || 0) - (ideasByAuthor.get(a.id)?.length || 0))
                  .map(u => {
                    const count = ideasByAuthor.get(u.id)?.length || 0
                    return (
                      <tr key={u.id} className="border-t border-white/10 hover:bg-white/5">
                        <Td>
                          <div className="flex items-center gap-2">
                            <AvatarBubble avatarId={u.avatar} initials={getInitials(u.first_name, u.last_name)} size="sm" />
                            <span>{u.first_name} {u.last_name}</span>
                          </div>
                        </Td>
                        <Td align="right" className="font-bold tabular-nums">{count}</Td>
                        <Td>
                          {count > 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
                              ✅ {count} idée{count > 1 ? 's' : ''}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-red-500/20 text-red-200 border border-red-400/40">
                              ❌ Aucune idée
                            </span>
                          )}
                        </Td>
                      </tr>
                    )
                  })}
              </tbody>
            </Table>
          </Section>
        </div>
      )}

      {editingIdea && (
        <IdeaEditModal
          idea={editingIdea}
          onClose={() => setEditingIdea(null)}
          onSaved={() => { setEditingIdea(null); setRefreshKey(k => k + 1) }}
        />
      )}
    </div>
  )
}

function StatusBadge({ status, released }) {
  if (!released) {
    return (
      <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-mk-gold/20 text-mk-gold border border-mk-gold/40">
        <Hourglass className="w-3 h-3" /> À publier
      </span>
    )
  }
  if (status === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-blue-500/20 text-blue-200 border border-blue-400/40">
        <Play className="w-3 h-3" /> En cours
      </span>
    )
  }
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
        <Check className="w-3 h-3" /> Terminée
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-white/10 text-orange-100 border border-white/30">
      <Eye className="w-3 h-3" /> Active
    </span>
  )
}

function Section({ title, actions, children }) {
  return (
    <section>
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h2 className="font-arcade uppercase text-lg text-mk-gold">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  )
}

function Table({ children }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-white/15 bg-mk-dark/40 backdrop-blur">
      <table className="min-w-full text-sm">
        {children}
      </table>
    </div>
  )
}

function Th({ children, align = 'left' }) {
  return (
    <th className={`px-3 py-2 text-${align} text-xs uppercase tracking-wider font-bold text-orange-100 bg-white/10`}>
      {children}
    </th>
  )
}
function Td({ children, align = 'left', className = '' }) {
  return (
    <td className={`px-3 py-2 text-${align} text-orange-100 ${className}`}>
      {children}
    </td>
  )
}

function FilterButton({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`px-2.5 py-1 rounded-md uppercase tracking-wider font-bold border ${
        active
          ? 'bg-mk-gold text-mk-dark border-mk-gold'
          : 'bg-white/5 text-orange-100 border-white/20 hover:bg-white/10'
      }`}
    >
      {children}
    </button>
  )
}

function SlotsBadge({ count }) {
  const color =
    count === 0 ? 'bg-red-500/20 text-red-200 border-red-400/40'
    : count < 3 ? 'bg-yellow-500/20 text-yellow-200 border-yellow-400/40'
    : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
  return (
    <span className={`inline-block text-xs font-bold px-2 py-1 rounded-full border ${color}`}>
      {count}/3
    </span>
  )
}
