import { Clock, Users, MessageCircle, Bot } from 'lucide-react'

// Détails étendus d'une idée — affichés au déroulement d'une ligne.
// L'auteur n'est jamais identifié.
export default function IdeaTooltip({ idea }) {
  return (
    <div className="px-4 py-3 bg-black/10 border-t border-black/10 space-y-3 text-sm">
      {idea.problem && (
        <div className="flex gap-2">
          <MessageCircle className="w-4 h-4 mt-0.5 shrink-0 opacity-80" />
          <div className="flex-1">
            <div className="font-bold text-xs uppercase tracking-wider opacity-70 mb-0.5">Problème</div>
            <p className="leading-snug">{idea.problem}</p>
          </div>
        </div>
      )}
      {idea.solution && (
        <div className="flex gap-2">
          <Bot className="w-4 h-4 mt-0.5 shrink-0 opacity-80" />
          <div className="flex-1">
            <div className="font-bold text-xs uppercase tracking-wider opacity-70 mb-0.5">Solution envisagée</div>
            <p className="leading-snug">{idea.solution}</p>
          </div>
        </div>
      )}
      {(idea.time_saved || idea.scope) && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {idea.time_saved && (
            <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/80 text-white font-bold">
              <Clock className="w-3 h-3" /> {idea.time_saved}
            </span>
          )}
          {idea.scope && (
            <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-sky-500/80 text-white font-bold">
              <Users className="w-3 h-3" /> {idea.scope}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
