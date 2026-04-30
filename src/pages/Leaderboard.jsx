import { useEffect, useState } from 'react'
import { TrendingUp, TrendingDown, Minus, Loader2, ChevronDown } from 'lucide-react'
import { isAirtableConfigured, fetchIdeasWithAuthors, fetchAllVotes, fetchLatestSnapshot } from '../lib/airtable.js'
import { computeRankedIdeas, trendOfRank } from '../lib/scores.js'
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
  const [ranked, setRanked] = useState([])
  const [snapshotRanks, setSnapshotRanks] = useState(new Map())
  const [snapshotDate, setSnapshotDate] = useState(null)
  const [loading, setLoading] = useState(true)
  const [demo, setDemo] = useState(false)
  const [expandedId, setExpandedId] = useState(null)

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
        const [ideas, votes] = await Promise.all([
          fetchIdeasWithAuthors(),
          fetchAllVotes()
        ])
        if (cancelled) return
        setRanked(computeRankedIdeas(ideas, votes))
        setDemo(false)

        // Snapshot — facultatif, échoue silencieusement si la table n'existe pas
        try {
          const snapshot = await fetchLatestSnapshot()
          if (!cancelled) {
            setSnapshotRanks(snapshot?.ranksByIdea || new Map())
            setSnapshotDate(snapshot?.date || null)
          }
        } catch (snapErr) {
          console.warn('Snapshot indisponible (flèches désactivées) :', snapErr.message)
          if (!cancelled) { setSnapshotRanks(new Map()); setSnapshotDate(null) }
        }
      } catch (err) {
        console.error(err)
        if (!cancelled) {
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
        {!demo && snapshotDate && (
          <span className="text-[11px] px-2 py-1 rounded bg-white/10 text-orange-100/80 border border-white/20" title="Référence pour les flèches">
            Flèches vs snapshot du {snapshotDate}
          </span>
        )}
        {!demo && !snapshotDate && (
          <span className="text-[11px] px-2 py-1 rounded bg-white/5 text-orange-100/60 border border-white/10" title="Va dans Admin → Créer snapshot pour activer les flèches">
            Pas encore de snapshot
          </span>
        )}
      </div>

      {loading && ranked.length === 0 ? (
        <div className="flex items-center gap-2 text-orange-100/90">
          <Loader2 className="w-4 h-4 animate-spin" /> Chargement…
        </div>
      ) : ranked.length === 0 ? (
        <EmptyState />
      ) : (
        <ol className="space-y-2">
          {ranked.map((idea, idx) => {
            const snap = snapshotRanks.get(idea.id)
            const trend = trendOfRank(idea.rank, snap?.rank)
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
      )}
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
        <div className="w-10 sm:w-12 flex items-center justify-center">
          <TrendIcon trend={trend} />
        </div>

        <div className="w-10 sm:w-12 flex items-center justify-center mk-rank-number text-2xl sm:text-3xl font-black">
          {rank}
        </div>

        <div className="flex items-center gap-3 flex-1 py-2 pr-3 min-w-0">
          <AvatarBubble avatarId={idea.author?.avatar} initials="?" size="md" />
          <div className="font-bold truncate text-base sm:text-lg leading-tight">
            {idea.task}
          </div>
        </div>

        <div className="flex items-center justify-end pr-3 sm:pr-5 min-w-[64px] gap-2">
          <div className="mk-rank-number text-2xl sm:text-3xl font-black tabular-nums">
            {idea.score}
          </div>
          <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''} opacity-60`} />
        </div>
      </div>
      {expanded && <IdeaTooltip idea={idea} />}
    </li>
  )
}

function TrendIcon({ trend }) {
  if (trend === 'up')   return <TrendingUp className="w-5 h-5 text-emerald-600" />
  if (trend === 'down') return <TrendingDown className="w-5 h-5 text-red-600" />
  return <Minus className="w-5 h-5 text-yellow-500" />
}

function EmptyState() {
  return (
    <div className="rounded-2xl bg-white/10 border border-white/20 p-8 text-center text-orange-100">
      <p className="font-bold text-lg mb-1">Aucune idée pour le moment 🏁</p>
      <p className="text-sm opacity-80">Sois le premier à passer la ligne de départ — soumets une idée !</p>
    </div>
  )
}
