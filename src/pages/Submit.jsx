import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Loader2, Send, Lightbulb, CalendarClock } from 'lucide-react'
import { isAirtableConfigured, submitIdea, fetchSettings } from '../lib/airtable.js'
import { getNextReleaseDate, formatReleaseDate } from '../lib/scores.js'

const TIMES = ['Moins de 30min/semaine', '30min–1h/semaine', '1h–3h/semaine', 'Plus de 3h/semaine', 'Besoin ponctuel']
const SCOPES = ['Moi seul·e', 'Mon équipe', 'Plusieurs équipes', 'Toute l\'entreprise', 'Je ne sais pas']

const LIMITS = { task: 80, problem: 200, solution: 200 }

export default function Submit({ user, onNeedAuth }) {
  useEffect(() => {
    if (!user) onNeedAuth()
  }, [user, onNeedAuth])

  const [task, setTask] = useState('')
  const [problem, setProblem] = useState('')
  const [solution, setSolution] = useState('')
  const [timeSaved, setTimeSaved] = useState(TIMES[1])
  const [scope, setScope] = useState(SCOPES[1])
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState(null)

  const [settings, setSettings] = useState({ release_day: 4, release_hour: 18 })

  useEffect(() => {
    if (!isAirtableConfigured) return
    fetchSettings().then(setSettings).catch(err => console.warn('Settings indisponibles', err))
  }, [])

  const releaseDate = useMemo(
    () => getNextReleaseDate(settings.release_day, settings.release_hour),
    [settings.release_day, settings.release_hour]
  )

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10 text-center text-orange-100">
        <p>Connecte-toi pour soumettre une idée 🏁</p>
      </div>
    )
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)
    if (!task.trim() || !problem.trim() || !solution.trim()) {
      setError('Tous les champs texte sont requis.')
      return
    }
    if (!isAirtableConfigured) {
      setError('Airtable non configuré (.env). Soumission impossible.')
      return
    }
    setSubmitting(true)
    try {
      await submitIdea({
        task: task.trim(),
        problem: problem.trim(),
        solution: solution.trim(),
        time_saved: timeSaved,
        scope,
        author: [user.id],
        status: 'active',
        release_date: releaseDate.toISOString()
      })
      setSuccess(true)
      setTask(''); setProblem(''); setSolution('')
      setTimeSaved(TIMES[1]); setScope(SCOPES[1])
    } catch (err) {
      console.error(err)
      setError(err.message || 'Erreur lors de la soumission')
    } finally {
      setSubmitting(false)
    }
  }

  if (success) {
    return (
      <div className="max-w-xl mx-auto px-4 py-10">
        <div className="rounded-2xl bg-gradient-to-b from-emerald-100 to-emerald-300 text-emerald-900 border-4 border-emerald-500 p-8 text-center shadow-2xl animate-slide-in-right">
          <CheckCircle2 className="w-14 h-14 mx-auto mb-3" />
          <h2 className="font-arcade text-2xl uppercase mb-2">Idée envoyée !</h2>
          <p className="mb-2">Ton idée est sur la grille de départ 🏁</p>
          <p className="mb-6 text-sm inline-flex items-center gap-1.5 bg-emerald-700/20 px-3 py-1.5 rounded-full">
            <CalendarClock className="w-4 h-4" />
            Publication le {formatReleaseDate(releaseDate)}
          </p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => setSuccess(false)}
              className="px-4 py-2 bg-mk-dark text-mk-gold rounded-lg font-bold uppercase tracking-wider hover:brightness-110"
            >
              Soumettre une autre
            </button>
            <Link
              to="/"
              className="px-4 py-2 bg-white text-mk-dark rounded-lg font-bold uppercase tracking-wider hover:brightness-95"
            >
              Voir le classement
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6">
      <div className="flex items-center gap-2 mb-4">
        <Lightbulb className="w-7 h-7 text-mk-gold" />
        <h1 className="font-arcade text-3xl uppercase tracking-wider text-mk-gold drop-shadow-[0_2px_0_rgba(0,0,0,0.5)]">
          Soumettre une idée
        </h1>
      </div>
      <p className="text-orange-100/90 text-sm mb-3">
        Décris une tâche que l'IA pourrait t'aider à automatiser ou accélérer.
      </p>
      <div className="mb-5 inline-flex items-center gap-1.5 text-xs text-orange-100 bg-mk-dark/40 border border-mk-gold/30 rounded-full px-3 py-1.5">
        <CalendarClock className="w-3.5 h-3.5 text-mk-gold" />
        Ton idée sera publiée le <strong className="text-mk-gold">{formatReleaseDate(releaseDate)}</strong>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 bg-mk-dark/50 backdrop-blur-md rounded-2xl border-2 border-mk-gold/40 p-5 shadow-xl">
        <Field
          label="Tâche concernée"
          value={task}
          onChange={setTask}
          placeholder="Ex : Rédaction des comptes-rendus"
          max={LIMITS.task}
        />
        <Field
          label="Problème actuel"
          value={problem}
          onChange={setProblem}
          placeholder="Ex : Je passe 1h après chaque réunion à reformuler mes notes"
          max={LIMITS.problem}
          textarea
        />
        <Field
          label="Quelle solution envisages-tu ? (IA, outil, automatisation…)"
          value={solution}
          onChange={setSolution}
          placeholder="Ex : Générer un compte-rendu structuré à partir de la transcription"
          max={LIMITS.solution}
          textarea
        />
        <div className="grid sm:grid-cols-2 gap-3">
          <Select label="Temps gagné estimé" value={timeSaved} onChange={setTimeSaved} options={TIMES} />
          <Select label="Périmètre" value={scope} onChange={setScope} options={SCOPES} />
        </div>

        {error && (
          <div className="text-sm bg-red-100 border border-red-400 text-red-800 rounded px-3 py-2">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full bg-mk-gold text-mk-dark font-arcade uppercase tracking-wider py-3 rounded-xl hover:brightness-110 disabled:opacity-60 flex items-center justify-center gap-2 border-b-4 border-yellow-700"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          {submitting ? 'Envoi…' : 'Envoyer mon idée'}
        </button>
      </form>
    </div>
  )
}

function Field({ label, value, onChange, placeholder, max, textarea }) {
  const remain = max - value.length
  const ok = remain >= 0
  const Comp = textarea ? 'textarea' : 'input'
  return (
    <label className="block">
      <div className="flex items-baseline justify-between">
        <span className="text-xs uppercase tracking-wider font-bold text-orange-100">{label}</span>
        <span className={`text-[11px] ${ok ? 'text-orange-100/70' : 'text-red-300'}`}>
          {value.length}/{max}
        </span>
      </div>
      <Comp
        value={value}
        maxLength={max}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={textarea ? 3 : undefined}
        className="mt-1 w-full rounded-lg border-2 border-white/20 bg-white/95 text-mk-dark px-3 py-2 outline-none focus:border-mk-gold"
      />
    </label>
  )
}

function Select({ label, value, onChange, options }) {
  return (
    <label className="block">
      <span className="text-xs uppercase tracking-wider font-bold text-orange-100">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-lg border-2 border-white/20 bg-white/95 text-mk-dark px-3 py-2 outline-none focus:border-mk-gold"
      >
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  )
}
