import { useState, useEffect } from 'react'
import { X, Loader2, Save } from 'lucide-react'
import { updateIdea, fetchSettings } from '../lib/airtable.js'
import { getNextReleaseDate } from '../lib/scores.js'

const TIMES = ['Moins de 30min/semaine', '30min–1h/semaine', '1h–3h/semaine', 'Plus de 3h/semaine', 'Besoin ponctuel']
const SCOPES = ['Moi seul·e', 'Mon équipe', 'Plusieurs équipes', 'Toute l\'entreprise', 'Je ne sais pas']
const STATUSES = [
  { value: 'active', label: 'Active (dans le classement)' },
  { value: 'in_progress', label: 'En cours (sortie du classement)' },
  { value: 'completed', label: 'Terminée' }
]

// Convertit une ISO string en valeur acceptable par <input type="datetime-local">
function isoToLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function localInputToIso(value) {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d) ? null : d.toISOString();
}

export default function IdeaEditModal({ idea, onClose, onSaved }) {
  const [task, setTask] = useState(idea.task || '')
  const [problem, setProblem] = useState(idea.problem || '')
  const [solution, setSolution] = useState(idea.solution || '')
  const [timeSaved, setTimeSaved] = useState(idea.time_saved || TIMES[1])
  const [scope, setScope] = useState(idea.scope || SCOPES[1])
  const [status, setStatus] = useState(idea.status || 'active')
  // Si l'idée n'a pas de date de publication, on la pré-remplira (effet ci-dessous)
  // selon le calendrier configuré dans la table Settings.
  const [releaseDate, setReleaseDate] = useState(isoToLocalInput(idea.release_date))

  useEffect(() => {
    if (releaseDate || !idea.release_date) {
      // Pas de date sur l'idée → on charge les settings et on pré-remplit
      if (!idea.release_date && !releaseDate) {
        fetchSettings()
          .then(s => {
            const next = getNextReleaseDate(s.release_day, s.release_hour)
            setReleaseDate(isoToLocalInput(next.toISOString()))
          })
          .catch(() => {
            const next = getNextReleaseDate()
            setReleaseDate(isoToLocalInput(next.toISOString()))
          })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  const handleSave = async (e) => {
    e.preventDefault()
    setError(null)
    if (!task.trim()) {
      setError('La tâche est requise.')
      return
    }
    setSaving(true)
    try {
      const fields = {
        task: task.trim(),
        problem: problem.trim(),
        solution: solution.trim(),
        time_saved: timeSaved,
        scope,
        status
      }
      const iso = localInputToIso(releaseDate)
      if (iso) fields.release_date = iso
      const result = await updateIdea(idea.id, fields)
      if (result?._strippedFields?.length) {
        setError(
          `Sauvegardé partiellement. Airtable a refusé : ${result._strippedFields.join(', ')}. ` +
          `Vérifie que ces champs existent bien dans la table Ideas (status = Single Select avec options ` +
          `"active", "in_progress", "completed" ; release_date = Date avec heure activée).`
        )
        return
      }
      onSaved()
    } catch (err) {
      console.error(err)
      setError(err.message || 'Erreur lors de la sauvegarde')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg my-8 rounded-2xl bg-gradient-to-b from-mk-sand to-mk-desert text-mk-dark shadow-2xl border-4 border-mk-gold p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Fermer"
          className="absolute top-3 right-3 p-1 rounded-full hover:bg-black/10"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="font-arcade text-xl uppercase mb-4">Modifier l'idée</h2>

        <form onSubmit={handleSave} className="space-y-3">
          <Field label="Tâche" value={task} onChange={setTask} max={80} />
          <Field label="Problème" value={problem} onChange={setProblem} max={200} textarea />
          <Field label="Quelle solution envisages-tu ? (IA, outil, automatisation…)" value={solution} onChange={setSolution} max={200} textarea />

          <div className="grid sm:grid-cols-2 gap-3">
            <Select label="Temps gagné" value={timeSaved} onChange={setTimeSaved} options={TIMES} />
            <Select label="Périmètre" value={scope} onChange={setScope} options={SCOPES} />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs uppercase tracking-wider font-bold">Statut</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="mt-1 w-full rounded-lg border-2 border-mk-dark/30 bg-white/95 px-3 py-2 outline-none focus:border-mk-dark"
              >
                {STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="text-xs uppercase tracking-wider font-bold">Date de publication</span>
              <input
                type="datetime-local"
                value={releaseDate}
                onChange={(e) => setReleaseDate(e.target.value)}
                className="mt-1 w-full rounded-lg border-2 border-mk-dark/30 bg-white/95 px-3 py-2 outline-none focus:border-mk-dark"
              />
            </label>
          </div>

          {error && (
            <div className="text-sm bg-red-100 border border-red-400 text-red-800 rounded px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex gap-2 justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-white/80 font-bold uppercase tracking-wider text-sm"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-mk-dark text-mk-gold font-bold uppercase tracking-wider text-sm flex items-center gap-2 disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Enregistrer
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function Field({ label, value, onChange, max, textarea }) {
  const remain = max - value.length
  const ok = remain >= 0
  const Comp = textarea ? 'textarea' : 'input'
  return (
    <label className="block">
      <div className="flex items-baseline justify-between">
        <span className="text-xs uppercase tracking-wider font-bold">{label}</span>
        <span className={`text-[11px] ${ok ? 'opacity-60' : 'text-red-700'}`}>{value.length}/{max}</span>
      </div>
      <Comp
        value={value}
        maxLength={max}
        onChange={(e) => onChange(e.target.value)}
        rows={textarea ? 3 : undefined}
        className="mt-1 w-full rounded-lg border-2 border-mk-dark/30 bg-white/95 px-3 py-2 outline-none focus:border-mk-dark"
      />
    </label>
  )
}

function Select({ label, value, onChange, options }) {
  return (
    <label className="block">
      <span className="text-xs uppercase tracking-wider font-bold">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-lg border-2 border-mk-dark/30 bg-white/95 px-3 py-2 outline-none focus:border-mk-dark"
      >
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  )
}
