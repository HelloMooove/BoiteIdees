import { useEffect, useMemo, useState } from 'react'
import { TrendingUp, TrendingDown, Minus, Loader2, ChevronDown, Trophy, Play, Check } from 'lucide-react'
import { isAirtableConfigured, fetchIdeasWithAuthors, fetchAllVotes, fetchLatestSnapshot, maybeAutoSnapshot } from '../lib/airtable.js'
import { computeRankedIdeas, scoreFromVotes, trendOfRank } from '../lib/scores.js'
import { AvatarBubble } from '../components/AvatarPicker.jsx'
import IdeaTooltip from '../components/IdeaTooltip.jsx'

const DEMO_IDEAS = [
  { id: 'd1', task: 'Rédaction des comptes-rendus', problem: 'Je passe 1h après chaque réunion à reformuler mes notes', solution: 'Générer un compte-rendu structuré à partir de la transcription', author: { first_name: 'Marie', last_name: 'D.', avatar: 'peach' }, time_saved: '30min–1h', scope: 'Mon équipe' },
  { id: 'd2', task: 'Réponses emails clients',      problem: 'Trop de mails répétitifs', solution: 'Pré-rédiger les réponses', author: { first_name: 'Thomas', last_name: 'B.', avatar: 'luigi' }, time_saved: '1h–3h', scope: 'Plusieurs équipes' },
  { id: 'd3', task: 'Rapports hebdomadaires',       problem: 'Compilation manuelle de données', solution: 'Génération auto à partir des outils', author: { first_name: 'Lucie', last_name: 'M.', avatar: 'rosalina' }, time_saved: 'Plus de 3h', scope: 'Mon équipe' },
  { id: 'd4', task: 'Veille concurrentielle',       problem: 'Lecture de 30+ articles/jour', solution: 'Résumés automatiques par thème', author: { first_name: 'Karim', last_name: 'O.', avatar: null }, time_saved: '1h–3h', scope: 'Plusieurs équipes' }
]
const DEMO_VOTES = [
  { user_id: 'u1', idea_id: 'd3', rank: 1 },
  { user_id: 'u1', idea_id: 'd1', rank: 2 },
  { user_id: 'u1', idea_id: 'd2', rank: 3 },
  { user_id: 'u2', idea_id: 'd3', rank: 1 },
  { user_id: 'u2', idea_id: 'd1', rank: 2 },
  { user_id: 'u3', idea_id: 'd1', rank: 1 },
  { user_id: 'u3', idea_id: 'd4', rank: 3 }
]
const DEMO_SNAPSHOT = new Map([
  ['d1', { rank: 1 }], ['d2', { rank: 2 }], ['d3', { rank: 3 }], ['d4', { rank: 4 }]
])

export default function Leaderboard() {
  const [ideas, setIdeas] = useState([])
  const [votes, setVotes] = useState([])
  const [ranked, setRanked] = useState([])
  const [snapshotRanks, setSnapshotRanks] = useState(new Map())
  const [prevSnapshotRanks, setPrevSnapshotRanks] = useState(new Map())
  const [snapshotDate, setSnapshotDate] = useState(null)
  const [prevSnapshotDate, setPrevSnapshotDate] = useState(null)
  const [loading, setLoading] = useState(true)
  const [demo, setDemo] = useState(false)
  const [expandedId, setExpandedId] = useState(null)
  const [viewMode, setViewMode] = useState('active') // 'active' | 'in_progress' | 'completed'

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!isAirtableConfigured) {
        if (cancelled) return
        setRanked(computeRankedIdeas(DEMO_IDEAS, DEMO_VOTES))
        setSnapshotRanks(DEMO_SNAPSHOT)
        setDemo(true)
        setLoading(false)
        return
      }
      try {
        // Données critiques (idées + votes) — échec ici = mode démo
        const [ideasData, votesData] = await Promise.all([
          fetchIdeasWithAuthors(),
          fetchAllVotes()
        ])
        if (cancelled) return
        const rankedNow = computeRankedIdeas(ideasData, votesData)
        setIdeas(ideasData)
        setVotes(votesData)
        setRanked(rankedNow)
        setDemo(false)

        // Auto-snapshot : si on a passé l'heure de release et qu'aucun snapshot
        // n'existe pour aujourd'hui, on en crée un automatiquement.
        // (silencieux : échec → on continue)
        const created = await maybeAutoSnapshot(rankedNow)

        // Snapshot — facultatif, échoue silencieusement si la table n'existe pas
        try {
          const snapshot = await fetchLatestSnapshot()
          if (!cancelled) {
            setSnapshotRanks(snapshot?.ranksByIdea || new Map())
            setPrevSnapshotRanks(snapshot?.prevRanksByIdea || new Map())
            setSnapshotDate(snapshot?.date || null)
            setPrevSnapshotDate(snapshot?.prevDate || null)
            if (created) console.info('[Snapshot] Créé automatiquement pour', snapshot?.date)
          }
        } catch (snapErr) {
          console.warn('Snapshot indisponible (flèches désactivées) :', snapErr.message)
          if (!cancelled) {
            setSnapshotRanks(new Map())
            setPrevSnapshotRanks(new Map())
            setSnapshotDate(null)
            setPrevSnapshotDate(null)
          }
        }
      } catch (err) {
        console.error(err)
        if (!cancelled) {
          setIdeas(DEMO_IDEAS)
          setVotes(DEMO_VOTES)
          setRanked(computeRankedIdeas(DEMO_IDEAS, DEMO_VOTES))
          setSnapshotRanks(DEMO_SNAPSHOT)
          setDemo(true)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    // Refetch toutes les 5s pour rester quasi temps-réel (Airtable n'a pas
    // de subscription realtime comme Supabase)
    const intervalId = setInterval(load, 5000)
    return () => { cancelled = true; clearInterval(intervalId) }
  }, [])

  // Liste filtrée selon la vue active
  const otherStatusList = useMemo(() => {
    if (viewMode === 'active') return []
    const now = new Date()
    const votesByIdea = new Map()
    votes.forEach(v => {
      if (!v.idea_id) return
      if (!votesByIdea.has(v.idea_id)) votesByIdea.set(v.idea_id, [])
      votesByIdea.get(v.idea_id).push(v)
    })
    return ideas
      .filter(i => {
        const released = !i.release_date || new Date(i.release_date) <= now
        return released && i.status === viewMode
      })
      .map(i => ({ ...i, score: scoreFromVotes(votesByIdea.get(i.id) || []) }))
      .sort((a, b) => b.score - a.score)
  }, [ideas, votes, viewMode])

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-6">
      <div className="mb-5 flex items-end justify-between flex-wrap gap-2">
        <div>
          <h1 className="font-arcade text-3xl sm:text-4xl uppercase tracking-wider text-mk-gold drop-shadow-[0_2px_0_rgba(0,0,0,0.5)]">
            🏆 Classement
          </h1>
          <p className="text-orange-100/90 text-sm">
            Cliquez sur une idée pour voir le détail.
          </p>
        </div>
        {demo && (
          <span className="text-[11px] px-2 py-1 rounded bg-white/10 text-orange-100 border border-white/20">
            Mode démo (Airtable non configuré)
          </span>
        )}
      </div>

      {/* Onglets de vue : Actives / En cours / Terminées */}
      <div className="mb-3 inline-flex rounded-lg border border-white/20 bg-mk-dark/40 p-0.5 backdrop-blur">
        <ViewTab
          icon={<Trophy className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
          label="Actives"
          count={ranked.length}
          active={viewMode === 'active'}
          onClick={() => { setViewMode('active'); setExpandedId(null) }}
        />
        <ViewTab
          icon={<Play className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
          label="En cours"
          count={ideas.filter(i => i.status === 'in_progress').length}
          active={viewMode === 'in_progress'}
          onClick={() => { setViewMode('in_progress'); setExpandedId(null) }}
        />
        <ViewTab
          icon={<Check className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
          label="Terminées"
          count={ideas.filter(i => i.status === 'completed').length}
          active={viewMode === 'completed'}
          onClick={() => { setViewMode('completed'); setExpandedId(null) }}
        />
      </div>

      {loading && ranked.length === 0 ? (
        <div className="flex items-center gap-2 text-orange-100/90">
          <Loader2 className="w-4 h-4 animate-spin" /> Chargement…
        </div>
      ) : viewMode === 'active' ? (
        ranked.length === 0 ? <EmptyState /> : (
          <ol className="space-y-2">
            {ranked.map((idea, idx) => {
              // Flèches FIGÉES : comparent le snapshot le plus récent au snapshot précédent.
              // Donc elles ne bougent pas pendant la semaine, seulement quand un nouveau
              // snapshot est créé (chaque jeudi 9h auto, ou via le bouton admin).
              const snap = snapshotRanks.get(idea.id)
              const prevSnap = prevSnapshotRanks.get(idea.id)
              const trend = (snap && prevSnap)
                ? trendOfRank(snap.rank, prevSnap.rank)
                : 'flat'
              return (
                <LeaderRow
                  key={idea.id}
                  idea={idea}
                  trend={trend}
                  delay={idx * 50}
                  expanded={expandedId === idea.id}
                  onToggle={() => setExpandedId(prev => prev === idea.id ? null : idea.id)}
                />
              )
            })}
          </ol>
        )
      ) : (
        otherStatusList.length === 0 ? (
          <EmptyStatusState mode={viewMode} />
        ) : (
          <ol className="space-y-2">
            {otherStatusList.map((idea, idx) => (
              <StatusRow
                key={idea.id}
                idea={idea}
                mode={viewMode}
                delay={idx * 50}
                expanded={expandedId === idea.id}
                onToggle={() => setExpandedId(prev => prev === idea.id ? null : idea.id)}
              />
            ))}
          </ol>
        )
      )}

      {!demo && viewMode === 'active' && snapshotDate && (
        <p className="mt-3 text-[11px] text-orange-100/50 text-right">
          {prevSnapshotDate
            ? <>Flèches : snapshot du <strong>{snapshotDate}</strong> vs snapshot du <strong>{prevSnapshotDate}</strong></>
            : <>1er snapshot pris le <strong>{snapshotDate}</strong> — les flèches se mettront à jour au prochain</>}
        </p>
      )}
    </div>
  )
}

function ViewTab({ icon, label, count, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1 px-2 sm:px-3 py-1 sm:py-1.5 rounded-md text-[10px] sm:text-xs uppercase tracking-tight sm:tracking-wider font-bold transition whitespace-nowrap ${
        active
          ? 'bg-mk-gold text-mk-dark shadow-md'
          : 'text-orange-100/80 hover:bg-white/10 hover:text-orange-50'
      }`}
    >
      {icon}
      {label}
      <span className={`text-[9px] sm:text-[10px] px-1 sm:px-1.5 py-0.5 rounded-full ${active ? 'bg-mk-dark/20' : 'bg-white/10'}`}>
        {count}
      </span>
    </button>
  )
}

function StatusRow({ idea, mode, delay, expanded, onToggle }) {
  const palette = mode === 'in_progress'
    ? { bg: 'rgba(66, 153, 225, 0.18)', text: '#FFF1D6', border: 'border-blue-300/40' }
    : { bg: 'rgba(72, 187, 120, 0.18)', text: '#FFF1D6', border: 'border-emerald-300/40' }
  const Icon = mode === 'in_progress' ? Play : Check
  const label = mode === 'in_progress' ? 'En cours' : 'Terminée'

  return (
    <li
      className={`rounded-xl mk-row-shadow overflow-hidden animate-slide-in-right transition-all duration-150 cursor-pointer hover:scale-[1.005] hover:brightness-110 border-2 ${palette.border}`}
      style={{ animationDelay: `${delay}ms`, background: palette.bg, color: palette.text }}
      onClick={onToggle}
    >
      <div className="flex items-stretch">
        <div className="w-10 sm:w-14 flex items-center justify-center">
          <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-md flex items-center justify-center bg-white/10 border border-white/20">
            <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 flex-1 py-1.5 sm:py-2 pr-2 sm:pr-3 min-w-0">
          <AvatarBubble avatarId={idea.author?.avatar} initials="?" size="sm" />
          <div className="min-w-0 flex-1">
            <div className="font-bold truncate text-sm sm:text-lg leading-tight">{idea.task}</div>
            <div className="text-[10px] sm:text-[11px] uppercase tracking-wider opacity-70 mt-0.5">{label}</div>
          </div>
        </div>
        <div className="flex items-center justify-end pr-2 sm:pr-5 min-w-[36px] sm:min-w-[64px] gap-2">
          <ChevronDown className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform ${expanded ? 'rotate-180' : ''} opacity-60`} />
        </div>
      </div>
      {expanded && <IdeaTooltip idea={idea} />}
    </li>
  )
}

function EmptyStatusState({ mode }) {
  const text = mode === 'in_progress'
    ? 'Aucune idée en cours pour le moment.'
    : 'Aucune idée terminée pour le moment.'
  return (
    <div className="rounded-2xl bg-white/10 border border-white/20 p-8 text-center text-orange-100">
      <p className="text-sm opacity-80">{text}</p>
    </div>
  )
}

function LeaderRow({ idea, trend, delay, expanded, onToggle }) {
  const rank = idea.rank
  const palette =
    rank === 1 ? { bg: '#FFD700', text: '#000' }
    : rank === 2 ? { bg: '#C0C0C0', text: '#000' }
    : rank === 3 ? { bg: '#CD7F32', text: '#fff' }
    : { bg: 'rgba(255,255,255,0.92)', text: '#1a1a1a' }

  return (
    <li
      className="rounded-xl mk-row-shadow overflow-hidden animate-slide-in-right transition-all duration-150 cursor-pointer hover:scale-[1.005] hover:brightness-105"
      style={{ animationDelay: `${delay}ms`, background: palette.bg, color: palette.text }}
      onClick={onToggle}
    >
      <div className="flex items-stretch">
        <div className="w-8 sm:w-12 flex items-center justify-center">
          <TrendIcon trend={trend} />
        </div>

        <div className="w-7 sm:w-12 flex items-center justify-center mk-rank-number text-xl sm:text-3xl font-black">
          {rank}
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-1 py-1.5 sm:py-2 pr-2 sm:pr-3 min-w-0">
          <AvatarBubble avatarId={idea.author?.avatar} initials="?" size="sm" />
          <div className="font-bold truncate text-sm sm:text-lg leading-tight">
            {idea.task}
          </div>
        </div>

        <div className="flex items-center justify-end pr-2 sm:pr-5 min-w-[52px] sm:min-w-[64px] gap-1 sm:gap-2">
          <div className="mk-rank-number text-xl sm:text-3xl font-black tabular-nums">
            {idea.score}
          </div>
          <ChevronDown className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform ${expanded ? 'rotate-180' : ''} opacity-60`} />
        </div>
      </div>
      {expanded && <IdeaTooltip idea={idea} />}
    </li>
  )
}

function TrendIcon({ trend }) {
  const cls = "w-4 h-4 sm:w-5 sm:h-5"
  if (trend === 'up')   return <TrendingUp className={`${cls} text-emerald-600`} />
  if (trend === 'down') return <TrendingDown className={`${cls} text-red-600`} />
  return <Minus className={`${cls} text-yellow-500`} />
}

function EmptyState() {
  return (
    <div className="rounded-2xl bg-white/10 border border-white/20 p-8 text-center text-orange-100">
      <p className="font-bold text-lg mb-1">Aucune idée pour le moment 🏁</p>
      <p className="text-sm opacity-80">Sois le premier à passer la ligne de départ — soumets une idée !</p>
    </div>
  )
}
