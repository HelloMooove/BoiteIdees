// Calcul scores et rangs en temps réel.
// rang 1 = 3 pts, rang 2 = 2 pts, rang 3 = 1 pt
export function pointsForRank(rank) {
  return Math.max(0, 4 - rank);
}

export function scoreFromVotes(votes) {
  return votes.reduce((sum, v) => sum + pointsForRank(v.rank), 0);
}

// Tendance basée sur le rang (1 = meilleur). Un rang qui DIMINUE = on monte au classement.
export function trendOfRank(currentRank, prevRank) {
  if (prevRank == null) return 'flat';
  if (currentRank < prevRank) return 'up';
  if (currentRank > prevRank) return 'down';
  return 'flat';
}

// Une idée est "visible" dans le classement si :
// - status = 'active' (ou non défini)
// - release_date est passée (ou non définie)
export function isIdeaVisible(idea, now = new Date()) {
  if (idea.status && idea.status !== 'active') return false;
  if (idea.release_date) {
    const rd = new Date(idea.release_date);
    if (!isNaN(rd) && rd > now) return false;
  }
  return true;
}

// Calcule le classement complet à partir des idées et de TOUS les votes actifs.
// Filtre les idées non visibles (en cours, terminées, ou pas encore publiées).
// Retourne un tableau d'idées triées par score décroissant, enrichies de
// { score, rank } calculés côté client en temps réel.
export function computeRankedIdeas(ideas, votes, { now = new Date() } = {}) {
  const visible = ideas.filter(i => isIdeaVisible(i, now));

  const votesByIdea = new Map();
  votes.forEach(v => {
    if (!v.idea_id) return;
    if (!votesByIdea.has(v.idea_id)) votesByIdea.set(v.idea_id, []);
    votesByIdea.get(v.idea_id).push(v);
  });

  const enriched = visible.map(i => ({
    ...i,
    score: scoreFromVotes(votesByIdea.get(i.id) || [])
  }));

  enriched.sort((a, b) => b.score - a.score);

  // Rangs avec gestion des égalités (1, 2, 2, 4)
  let lastScore = null;
  let lastRank = 0;
  enriched.forEach((item, idx) => {
    if (item.score !== lastScore) {
      lastRank = idx + 1;
      lastScore = item.score;
    }
    item.rank = lastRank;
  });

  return enriched;
}

// Prochaine occurrence du jour `targetDay` (0=dimanche, 6=samedi) à `hour:00`.
// Si on est déjà ce jour-là après l'heure cible, on vise la semaine suivante.
export function getNextReleaseDate(targetDay = 4, hour = 18, now = new Date()) {
  const d = new Date(now);
  const day = d.getDay();
  let delta = (targetDay - day + 7) % 7;
  if (delta === 0 && (d.getHours() > hour || (d.getHours() === hour && d.getMinutes() > 0))) {
    delta = 7;
  }
  d.setDate(d.getDate() + delta);
  d.setHours(hour, 0, 0, 0);
  return d;
}

// Backward-compat : alias vers la version paramétrable, défaut jeudi 18h.
export function getNextThursdayEvening(now = new Date()) {
  return getNextReleaseDate(4, 18, now);
}

export const DAY_NAMES = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

// Les votes sont OUVERTS sauf entre vote_cutoff_hour et release_hour le jour de release.
// Hors release_day → toujours ouverts.
// Exemple : release_day=4 (jeudi), cutoff=9, release=18 → fermé jeudi 9h–18h.
export function isVotingOpen(now, settings) {
  if (!settings) return true;
  const { release_day, release_hour, vote_cutoff_hour } = settings;
  if (now.getDay() !== release_day) return true;
  const h = now.getHours() + now.getMinutes() / 60;
  if (h < vote_cutoff_hour) return true;
  if (h >= release_hour) return true;
  return false;
}

// Prochain horaire de fin de votes
export function getNextVoteCutoff(settings, now = new Date()) {
  return getNextReleaseDate(settings.release_day, settings.vote_cutoff_hour, now);
}

// Prochain horaire de réouverture (= prochaine release)
export function getNextReleaseFromSettings(settings, now = new Date()) {
  return getNextReleaseDate(settings.release_day, settings.release_hour, now);
}

export function formatReleaseDate(date) {
  const d = new Date(date);
  if (isNaN(d)) return '';
  return d.toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
  });
}

// ──── Deadline (informatif, pas bloquant) — prochain jeudi 9h ────
export function getNextDeadline(now = new Date()) {
  const d = new Date(now);
  const day = d.getDay(); // 4 = jeudi
  let delta = (4 - day + 7) % 7;
  if (delta === 0 && (d.getHours() > 9 || (d.getHours() === 9 && d.getMinutes() > 0))) {
    delta = 7;
  }
  d.setDate(d.getDate() + delta);
  d.setHours(9, 0, 0, 0);
  return d;
}

export function formatDeadline(deadline) {
  const opts = { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' };
  return deadline.toLocaleDateString('fr-FR', opts);
}

export function timeUntil(deadline, now = new Date()) {
  const ms = deadline - now;
  if (ms <= 0) return { expired: true, hours: 0, days: 0, urgent: false };
  const hours = Math.floor(ms / (1000 * 60 * 60));
  const days = Math.floor(hours / 24);
  return { expired: false, hours, days, urgent: hours < 24 };
}

// ──── Helpers de date pour les filtres admin ────
export function startOfWeekMonday(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function startOfMonth(date = new Date()) {
  const d = new Date(date);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}
