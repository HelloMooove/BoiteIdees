import { useEffect, useMemo, useState, useCallback } from 'react'
import { Loader2, X, Trophy, Clock, AlertCircle, Lightbulb, Hand, ChevronDown, Lock } from 'lucide-react'
import { isAirtableConfigured, fetchIdeasWithAuthors, fetchUserVotes, fetchSettings, upsertVote as apiUpsertVote, removeVote as apiRemoveVote } from '../lib/airtable.js'
import { formatDeadline, timeUntil, pointsForRank, isVotingOpen, getNextReleaseFromSettings, getNextVoteCutoff, isIdeaVisible } from '../lib/scores.js'
import { AvatarBubble } from '../components/AvatarPicker.jsx'
import IdeaTooltip from '../components/IdeaTooltip.jsx'

export default function Vote({ user, onNeedAuth }) {
  useEffect(() => { if (!user) onNeedAuth() }, [user, onNeedAuth])

  const [ideas, setIdeas] = useState([])
  const [loading, setLoading] = useState(true)
  // slots[rank] = idea_id | null
  const [slots, setSlots] = useState({ 1: null, 2: null, 3: null })
  const [draggingIdeaId, setDraggingIdeaId] = useState(null)
  const [selectedIdeaId, setSelectedIdeaId] = useState(null) // mobile tap-to-select
  const [confirm, setConfirm] = useState(null) // { rank, newIdeaId, oldIdeaId }
  const [savingMsg, setSavingMsg] = useState(null)
  const [expandedIdeaId, setExpandedIdeaId] = useState(null)
  const [settings, setSettings] = useState(null)

  useEffect(() => {
    if (!isAirtableConfigured) return
    fetchSettings().then(setSettings).catch(err => console.warn('Settings indisponibles', err))
  }, [])

  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])
  // Deadline = prochaine fermeture des votes selon les settings admin (par défaut jeudi 9h)
  const deadline = useMemo(
    () => settings ? getNextVoteCutoff(settings, now) : null,
    [settings, now]
  )
  const remaining = deadline ? timeUntil(deadline, now) : { expired: false, hours: 0, days: 0, urgent: false }

  const votingOpen = useMemo(() => isVotingOpen(now, settings), [now, settings])
  const reopensAt = useMemo(() => settings ? getNextReleaseFromSettings(settings, now) : null, [settings, now])

  useEffect(() => {
    if (!user) return
    let cancelled = false
    async function load() {
      setLoading(true)
      if (!isAirtableConfigured) {
        setIdeas([])
        setLoading(false)
        return
      }
      try {
        const [allIdeas, votesData] = await Promise.all([
          fetchIdeasWithAuthors(),
          fetchUserVotes(user.id)
        ])
        // Mêmes critères que sur le leaderboard : seules les idées
        // actives ET déjà publiées sont votables.
        const now = new Date()
        const ideasData = allIdeas.filter(i => isIdeaVisible(i, now))
        const next = { 1: null, 2: null, 3: null }
        votesData.forEach(v => { next[v.rank] = v.idea_id })
        if (!cancelled) {
          setIdeas(ideasData)
          setSlots(next)
        }
      } catch (err) {
        console.error(err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [user])

  const upsertSlot = useCallback(async (rank, ideaId) => {
    if (!isAirtableConfigured) return
    setSavingMsg('Enregistrement…')
    try {
      await apiUpsertVote(user.id, ideaId, rank)
      setSavingMsg('✓ Enregistré')
      setTimeout(() => setSavingMsg(null), 1500)
    } catch (err) {
      console.error(err)
      setSavingMsg('Erreur d\'enregistrement')
    }
  }, [user])

  const removeSlot = useCallback(async (rank) => {
    if (!votingOpen) {
      setSavingMsg('🔒 Votes fermés')
      setTimeout(() => setSavingMsg(null), 2000)
      return
    }
    setSlots(prev => ({ ...prev, [rank]: null }))
    if (!isAirtableConfigured) return
    setSavingMsg('Mise à jour…')
    try {
      await apiRemoveVote(user.id, rank)
      setSavingMsg('✓ Retiré')
      setTimeout(() => setSavingMsg(null), 1500)
    } catch (err) {
      console.error(err)
      setSavingMsg('Erreur')
    }
  }, [user, votingOpen])

  const placeIdea = useCallback(async (rank, ideaId) => {
    let next = { ...slots }
    for (const r of [1, 2, 3]) {
      if (Number(r) !== rank && next[r] === ideaId) next[r] = null
    }
    next[rank] = ideaId
    setSlots(next)
    setSelectedIdeaId(null)
    await upsertSlot(rank, ideaId)
  }, [slots, upsertSlot])

  const tryPlace = (rank, ideaId) => {
    if (!ideaId) return
    if (!votingOpen) {
      setSavingMsg('🔒 Votes fermés')
      setTimeout(() => setSavingMsg(null), 2000)
      return
    }
    if (slots[rank] && slots[rank] !== ideaId) {
      setConfirm({ rank, newIdeaId: ideaId, oldIdeaId: slots[rank] })
    } else {
      placeIdea(rank, ideaId)
    }
  }

  const onDragStart = (e, ideaId) => {
    setDraggingIdeaId(ideaId)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', ideaId)
  }
  const onDragOver = (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move' }
  const onDrop = (rank, e) => {
    e.preventDefault()
    const id = e.dataTransfer.getData('text/plain') || draggingIdeaId
    setDraggingIdeaId(null)
    if (id) tryPlace(rank, id)
  }

  const onTapIdea = (ideaId) => {
    setSelectedIdeaId(prev => prev === ideaId ? null : ideaId)
  }
  const onTapSlot = (rank) => {
    if (selectedIdeaId) tryPlace(rank, selectedIdeaId)
  }

  const ideaById = useMemo(() => Object.fromEntries(ideas.map(i => [i.id, i])), [ideas])

  if (!user) {
    return <div className="max-w-2xl mx-auto px-4 py-10 text-center text-orange-100">Connecte-toi pour voter 🏁</div>
  }

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-6">
      <div className="flex items-end justify-between flex-wrap gap-3 mb-4">
        <div>
          <h1 className="font-arcade text-3xl sm:text-4xl uppercase tracking-wider text-mk-gold drop-shadow-[0_2px_0_rgba(0,0,0,0.5)]">
            🗳️ Mes votes
          </h1>
          <p className="text-orange-100/90 text-sm">
            Place tes 3 idées favorites sur le podium. Tu peux les modifier à tout moment.
          </p>
        </div>
        {deadline && <DeadlineChip deadline={deadline} remaining={remaining} />}
      </div>

      {!votingOpen && (
        <div className="mb-5 rounded-xl border-2 border-red-400/60 bg-red-500/20 backdrop-blur p-4 flex items-start gap-3">
          <Lock className="w-5 h-5 text-red-200 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="font-arcade uppercase text-sm text-red-100">Votes fermés</div>
            <p className="text-sm text-red-100/90">
              Les nouvelles idées sont en cours de préparation.
              {reopensAt && <> Réouverture le <strong>{formatDeadline(reopensAt)}</strong>.</>}
            </p>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Podium */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-arcade text-lg uppercase text-mk-gold flex items-center gap-2">
              <Trophy className="w-5 h-5" /> Mon podium
            </h2>
            {savingMsg && <span className="text-xs text-orange-100/80">{savingMsg}</span>}
          </div>
          {[1, 2, 3].map(rank => (
            <Slot
              key={rank}
              rank={rank}
              idea={slots[rank] ? ideaById[slots[rank]] : null}
              onDragOver={onDragOver}
              onDrop={(e) => onDrop(rank, e)}
              onRemove={() => removeSlot(rank)}
              onTap={() => onTapSlot(rank)}
              highlighted={Boolean(selectedIdeaId)}
            />
          ))}
        </div>

        {/* Liste des idées */}
        <div>
          <h2 className="font-arcade text-lg uppercase text-mk-gold mb-3 flex items-center gap-2">
            <Lightbulb className="w-5 h-5" /> Idées disponibles
            <span className="text-xs text-orange-100/70 font-normal normal-case">— glisse ou tape</span>
          </h2>
          {loading ? (
            <div className="flex items-center gap-2 text-orange-100/90"><Loader2 className="w-4 h-4 animate-spin" /> Chargement…</div>
          ) : (
            <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
              {ideas.length === 0 && (
                <div className="text-orange-100/80 italic text-sm bg-white/5 rounded p-3 border border-white/10">
                  Aucune idée à voter pour le moment.
                </div>
              )}
              {ideas.map(idea => {
                const placedRank = Object.entries(slots).find(([_, id]) => id === idea.id)?.[0]
                const isSelected = selectedIdeaId === idea.id
                const isExpanded = expandedIdeaId === idea.id
                return (
                  <IdeaCard
                    key={idea.id}
                    idea={idea}
                    placedRank={placedRank ? Number(placedRank) : null}
                    selected={isSelected}
                    expanded={isExpanded}
                    onDragStart={(e) => onDragStart(e, idea.id)}
                    onTap={() => onTapIdea(idea.id)}
                    onToggleExpand={() => setExpandedIdeaId(prev => prev === idea.id ? null : idea.id)}
                  />
                )
              })}
            </div>
          )}
        </div>
      </div>

      {selectedIdeaId && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-mk-dark/95 text-mk-gold rounded-full px-4 py-2 text-sm shadow-2xl border border-mk-gold/60 z-30 flex items-center gap-2 lg:hidden">
          <Hand className="w-4 h-4" />
          Tape sur un slot du podium pour placer
        </div>
      )}

      {confirm && (
        <ConfirmSwap
          oldIdea={ideaById[confirm.oldIdeaId]}
          newIdea={ideaById[confirm.newIdeaId]}
          rank={confirm.rank}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            placeIdea(confirm.rank, confirm.newIdeaId)
            setConfirm(null)
          }}
        />
      )}
    </div>
  )
}

function DeadlineChip({ deadline, remaining }) {
  const urgent = remaining.urgent
  const expired = remaining.expired
  return (
    <div className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border-2 ${
      expired ? 'bg-red-500/30 border-red-400 text-red-100'
      : urgent ? 'bg-orange-500/40 border-orange-300 text-white animate-pulse-gold'
      : 'bg-mk-dark/60 border-mk-gold/40 text-mk-gold'
    }`}>
      <Clock className="w-4 h-4" />
      <div className="text-xs leading-tight">
        <div className="uppercase tracking-wider font-bold">Prochaine deadline (info)</div>
        <div className="opacity-90">{formatDeadline(deadline)}</div>
      </div>
    </div>
  )
}

function Slot({ rank, idea, onDragOver, onDrop, onRemove, onTap, highlighted }) {
  const palette =
    rank === 1 ? 'border-mk-gold bg-yellow-300/15'
    : rank === 2 ? 'border-gray-200 bg-white/10'
    : 'border-orange-400 bg-orange-300/10'
  const points = pointsForRank(rank)
  return (
    <div
      onDragOver={onDragOver}
      onDrop={onDrop}
      onClick={onTap}
      className={`group relative rounded-xl border-4 border-dashed ${palette} p-3 min-h-[88px] transition ${highlighted ? 'ring-2 ring-mk-gold/70 cursor-pointer' : ''}`}
    >
      <div className="absolute -top-3 left-3 bg-mk-dark text-mk-gold px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border border-mk-gold/50">
        Rang {rank} · {points} pt{points > 1 ? 's' : ''}
      </div>
      {idea ? (
        <div className="flex items-center gap-3 pt-1">
          <AvatarBubble avatarId={idea.author?.avatar} initials="?" size="md" />
          <div className="flex-1 min-w-0">
            <div className="font-bold text-orange-50 truncate">{idea.task}</div>
            <div className="text-xs text-orange-100/70 truncate">
              {idea.time_saved} · {idea.scope}
            </div>
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); onRemove() }}
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-orange-100"
            aria-label="Retirer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-center h-full text-orange-100/60 italic text-sm pt-3">
          Glisse ou tape une idée ici
        </div>
      )}
    </div>
  )
}

function IdeaCard({ idea, placedRank, selected, expanded, onDragStart, onTap, onToggleExpand }) {
  return (
    <div
      className={`rounded-xl border-2 transition overflow-hidden bg-white/5 hover:bg-white/10 ${
        selected ? 'border-mk-gold ring-2 ring-mk-gold/60 bg-mk-gold/10' : 'border-white/15'
      }`}
    >
      <div
        draggable
        onDragStart={onDragStart}
        onClick={onTap}
        className="cursor-grab active:cursor-grabbing p-3 flex items-center gap-3"
      >
        <AvatarBubble avatarId={idea.author?.avatar} initials="?" size="md" />
        <div className="flex-1 min-w-0">
          <div className="font-bold text-orange-50 truncate">{idea.task}</div>
          <div className="text-[11px] text-orange-100/70 flex flex-wrap gap-1 mt-0.5">
            {idea.time_saved && <span className="px-1.5 py-0.5 rounded bg-black/25">{idea.time_saved}</span>}
            {idea.scope && <span className="px-1.5 py-0.5 rounded bg-black/25">{idea.scope}</span>}
          </div>
        </div>
        {placedRank && (
          <span className="text-[11px] uppercase font-bold text-mk-gold px-2 py-1 rounded-full border border-mk-gold/60 bg-mk-dark/60">
            Rang {placedRank}
          </span>
        )}
        <button
          onClick={(e) => { e.stopPropagation(); onToggleExpand() }}
          className="p-1.5 rounded-full text-orange-100/70 hover:bg-white/10 hover:text-orange-100"
          aria-label={expanded ? 'Replier' : 'Déplier'}
          title={expanded ? 'Replier' : 'Voir le détail'}
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {expanded && (
        <div className="text-orange-50">
          <IdeaTooltip idea={idea} />
        </div>
      )}
    </div>
  )
}

function ConfirmSwap({ oldIdea, newIdea, rank, onCancel, onConfirm }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onCancel}>
      <div
        className="bg-gradient-to-b from-mk-sand to-mk-desert text-mk-dark rounded-2xl border-4 border-mk-gold shadow-2xl p-6 max-w-sm w-full"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 mb-3">
          <AlertCircle className="w-5 h-5" />
          <h3 className="font-arcade uppercase text-lg">Remplacer ?</h3>
        </div>
        <p className="text-sm mb-4">
          <strong>« {oldIdea?.task} »</strong> sera retirée du rang {rank}.<br />
          <strong>« {newIdea?.task} »</strong> prendra sa place.
        </p>
        <div className="flex gap-2 justify-end">
          <button onClick={onCancel} className="px-3 py-2 rounded-lg bg-white/80 font-bold uppercase tracking-wider text-sm">Annuler</button>
          <button onClick={onConfirm} className="px-3 py-2 rounded-lg bg-mk-dark text-mk-gold font-bold uppercase tracking-wider text-sm">Confirmer</button>
        </div>
      </div>
    </div>
  )
}
