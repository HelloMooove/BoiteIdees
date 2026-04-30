const baseId = import.meta.env.VITE_AIRTABLE_BASE_ID;
const pat = import.meta.env.VITE_AIRTABLE_PAT;

export const isAirtableConfigured = Boolean(baseId && pat);

if (!isAirtableConfigured) {
  console.warn(
    '[Airtable] VITE_AIRTABLE_BASE_ID et/ou VITE_AIRTABLE_PAT manquants. ' +
    'Créez un fichier .env à la racine — voir .env.example.'
  );
}

const API_URL = `https://api.airtable.com/v0/${baseId}`;

// Noms des tables — adapter ici si tu as renommé quelque chose dans Airtable
const TABLES = {
  USERS: 'Users',
  IDEAS: 'Ideas',
  VOTES: 'Votes',
  SNAPSHOTS: 'RankSnapshots',
  SETTINGS: 'Settings'
};

// Valeurs par défaut si la table Settings n'existe pas ou est vide
// release_day : jour du cycle (4 = jeudi)
// vote_cutoff_hour : heure à laquelle les votes se ferment (9h)
// release_hour : heure à laquelle les nouvelles idées sortent + snapshot pris (18h)
const DEFAULT_SETTINGS = { release_day: 4, vote_cutoff_hour: 9, release_hour: 18 };

export async function airtableFetch(path, options = {}) {
  if (!isAirtableConfigured) return { records: [] };
  const url = path.startsWith('http') ? path : `${API_URL}/${path}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Authorization': `Bearer ${pat}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    console.error('Airtable Error:', errorData);
    const detail = errorData?.error?.message
      || errorData?.error?.type
      || `${response.status} ${response.statusText}`;
    throw new Error(`Erreur Airtable ${response.status}: ${detail}`);
  }
  return response.json();
}

export async function fetchAllRecords(tableName, queryParams = '') {
  let records = [];
  let offset = null;
  do {
    const offsetParam = offset ? `${queryParams ? '&' : '?'}offset=${encodeURIComponent(offset)}` : '';
    const data = await airtableFetch(`${encodeURIComponent(tableName)}${queryParams}${offsetParam}`);
    if (data.records) records = records.concat(data.records);
    offset = data.offset;
  } while (offset);
  return records;
}

// ──────────────────────────── USERS ────────────────────────────

export async function fetchAllUsers() {
  const records = await fetchAllRecords(TABLES.USERS);
  return records.map(r => ({
    id: r.id,
    first_name: r.fields.first_name || '',
    last_name: r.fields.last_name || '',
    avatar: r.fields.avatar || null,
    is_admin: r.fields.is_admin || false,
    last_voted_at: r.fields.last_voted_at || null,
    created_at: r.createdTime
  }));
}

export async function loginOrRegister(firstName, lastName, avatar) {
  const escFn = firstName.replace(/"/g, '\\"').toLowerCase();
  const escLn = lastName.replace(/"/g, '\\"').toLowerCase();
  const formula = `AND(LOWER({first_name})="${escFn}",LOWER({last_name})="${escLn}")`;
  const query = `?filterByFormula=${encodeURIComponent(formula)}`;
  const records = await fetchAllRecords(TABLES.USERS, query);

  if (records.length > 0) {
    const userRec = records[0];
    let user = { id: userRec.id, ...userRec.fields };
    if (avatar && avatar !== user.avatar) {
      const res = await airtableFetch(TABLES.USERS, {
        method: 'PATCH',
        body: JSON.stringify({ records: [{ id: user.id, fields: { avatar } }] })
      });
      user = { id: res.records[0].id, ...res.records[0].fields };
    }
    return user;
  } else {
    const fields = { first_name: firstName, last_name: lastName };
    if (avatar) fields.avatar = avatar;
    const res = await airtableFetch(TABLES.USERS, {
      method: 'POST',
      body: JSON.stringify({ records: [{ fields }] })
    });
    return { id: res.records[0].id, ...res.records[0].fields };
  }
}

// Note : on ne touche plus à users.last_voted_at — c'est un champ "Last Modified Time"
// auto-calculé par Airtable (et donc non-écrivable). On déduit la "dernière activité
// de vote" d'un user en prenant le max(votes.updated_at) — voir computeLastVotedByUser.

// ──────────────────────────── IDEAS ────────────────────────────

export async function fetchIdeasWithAuthors() {
  const [ideasRecs, usersRecs] = await Promise.all([
    fetchAllRecords(TABLES.IDEAS),
    fetchAllRecords(TABLES.USERS)
  ]);

  const usersMap = new Map(usersRecs.map(u => [u.id, u.fields]));

  return ideasRecs.map(rec => {
    const fields = rec.fields;
    const authorId = Array.isArray(fields.author) && fields.author[0] ? fields.author[0] : null;
    const author = authorId ? { id: authorId, ...usersMap.get(authorId) } : null;
    return {
      id: rec.id,
      task: fields.task,
      problem: fields.problem,
      solution: fields.solution,
      time_saved: fields.time_saved,
      scope: fields.scope,
      status: fields.status || 'active',
      release_date: fields.release_date || null,
      created_at: rec.createdTime,
      author
    };
  });
}

export async function updateIdea(ideaId, fields) {
  const res = await patchWithFallback(TABLES.IDEAS, ideaId, fields, OPTIONAL_IDEA_FIELDS);
  const out = res.records[0];
  if (res._strippedFields) out._strippedFields = res._strippedFields;
  return out;
}

// Champs optionnels qu'on retire automatiquement si Airtable renvoie 422
// (probablement parce qu'ils n'existent pas encore dans le schéma)
const OPTIONAL_IDEA_FIELDS = ['status', 'release_date'];

async function postWithFallback(table, fields, optionalFields) {
  try {
    return await airtableFetch(table, {
      method: 'POST',
      body: JSON.stringify({ records: [{ fields }] })
    });
  } catch (err) {
    if (!String(err.message).includes('422')) throw err;
    const minimal = { ...fields };
    const stripped = optionalFields.filter(f => f in minimal);
    stripped.forEach(f => delete minimal[f]);
    if (stripped.length === 0) throw err;
    console.warn(`[Airtable] 422 sur ${table} — retente sans : ${stripped.join(', ')}`);
    const result = await airtableFetch(table, {
      method: 'POST',
      body: JSON.stringify({ records: [{ fields: minimal }] })
    });
    result._strippedFields = stripped;
    return result;
  }
}

async function patchWithFallback(table, id, fields, optionalFields) {
  try {
    return await airtableFetch(table, {
      method: 'PATCH',
      body: JSON.stringify({ records: [{ id, fields }] })
    });
  } catch (err) {
    if (!String(err.message).includes('422')) throw err;
    const minimal = { ...fields };
    const stripped = optionalFields.filter(f => f in minimal);
    stripped.forEach(f => delete minimal[f]);
    if (stripped.length === 0) throw err;
    console.warn(`[Airtable] 422 sur ${table} — retente sans : ${stripped.join(', ')}`);
    const result = await airtableFetch(table, {
      method: 'PATCH',
      body: JSON.stringify({ records: [{ id, fields: minimal }] })
    });
    result._strippedFields = stripped;
    return result;
  }
}

export async function submitIdea(ideaFields) {
  const res = await postWithFallback(TABLES.IDEAS, ideaFields, OPTIONAL_IDEA_FIELDS);
  return { id: res.records[0].id, ...res.records[0].fields };
}

export async function deleteIdea(ideaId) {
  await airtableFetch(`${TABLES.IDEAS}/${ideaId}`, { method: 'DELETE' });
}

// ──────────────────────────── VOTES ────────────────────────────
// Votes permanents : un user a 3 slots (rang 1, 2, 3) modifiables à tout moment.
// Pas de week_start. updated_at sur chaque vote pour tracer la dernière modif.

export async function fetchAllVotes() {
  const records = await fetchAllRecords(TABLES.VOTES);
  return records.map(r => ({
    id: r.id,
    user_id: Array.isArray(r.fields.user) ? r.fields.user[0] : null,
    idea_id: Array.isArray(r.fields.idea) ? r.fields.idea[0] : null,
    rank: r.fields.rank,
    updated_at: r.fields.updated_at || null
  }));
}

export async function fetchUserVotes(userId) {
  const all = await fetchAllVotes();
  return all.filter(v => v.user_id === userId);
}

// Place une idée dans un slot (rang) du user. On PATCH le vote existant à ce rang
// quand c'est possible (pas de DELETE + INSERT) pour éviter un état transitoire
// où l'idée perd des points entre les deux opérations.
// updated_at sur la table Votes est un "Last Modified Time" Airtable, auto-renseigné.
export async function upsertVote(userId, ideaId, rank) {
  const r = Number(rank);
  const userVotes = await fetchUserVotes(userId);
  const existingAtRank = userVotes.find(v => v.rank === r);
  const existingForIdea = userVotes.find(v => v.idea_id === ideaId);

  // No-op si le vote est déjà exactement ce qu'on veut
  if (existingAtRank && existingAtRank.idea_id === ideaId) return;

  const ops = [];

  // Si l'idée était déjà placée à un autre rang, on retire ce vote-là (en parallèle)
  if (existingForIdea && existingForIdea.rank !== r) {
    ops.push(airtableFetch(`${TABLES.VOTES}/${existingForIdea.id}`, { method: 'DELETE' }));
  }

  if (existingAtRank) {
    // PATCH : on pointe le vote existant vers la nouvelle idée — un seul appel,
    // l'idée précédente perd ses points et la nouvelle les gagne en même temps.
    ops.push(airtableFetch(TABLES.VOTES, {
      method: 'PATCH',
      body: JSON.stringify({
        records: [{ id: existingAtRank.id, fields: { idea: [ideaId] } }]
      })
    }));
  } else {
    // Pas de vote à ce rang → on en crée un
    ops.push(airtableFetch(TABLES.VOTES, {
      method: 'POST',
      body: JSON.stringify({
        records: [{ fields: { user: [userId], idea: [ideaId], rank: r } }]
      })
    }));
  }

  await Promise.all(ops);
}

export async function removeVote(userId, rank) {
  const userVotes = await fetchUserVotes(userId);
  const toDelete = userVotes.filter(v => v.rank === Number(rank));
  for (const v of toDelete) {
    await airtableFetch(`${TABLES.VOTES}/${v.id}`, { method: 'DELETE' });
  }
}

// Construit un Map<userId, ISOdate> avec la dernière activité de vote de chaque user.
export function computeLastVotedByUser(votes) {
  const map = new Map();
  votes.forEach(v => {
    if (!v.user_id || !v.updated_at) return;
    const prev = map.get(v.user_id);
    if (!prev || v.updated_at > prev) map.set(v.user_id, v.updated_at);
  });
  return map;
}

// ──────────────────────────── SNAPSHOTS ────────────────────────────
// Table RankSnapshots : { idea (link), rank, score, snapshot_date }
// Idéalement écrits par une automation/Edge Function chaque nuit à 8h.

// Retourne les DEUX snapshots les plus récents (le courant et le précédent).
// On regroupe les records par "batch" basé sur leur createdTime (les records
// d'un même snapshot sont écrits à quelques ms d'intervalle via un seul POST).
// Cela permet d'avoir plusieurs snapshots distincts dans la même journée.
//   - date / ranksByIdea       → snapshot le plus récent
//   - prevDate / prevRanksByIdea → snapshot d'avant (référence pour la tendance)
export async function fetchLatestSnapshot() {
  const records = await fetchAllRecords(TABLES.SNAPSHOTS);
  if (records.length === 0) return null;

  // Tri par createdTime décroissant (plus récent en premier)
  const sorted = [...records].sort((a, b) => new Date(b.createdTime) - new Date(a.createdTime));

  // Regroupement en "batches" : records créés à moins de 30s d'intervalle = même snapshot
  const BATCH_WINDOW_MS = 30_000;
  const batches = [];
  let current = null;
  for (const r of sorted) {
    const t = new Date(r.createdTime).getTime();
    if (current && (current.minTime - t) < BATCH_WINDOW_MS) {
      current.records.push(r);
      current.minTime = Math.min(current.minTime, t);
    } else {
      current = { records: [r], minTime: t, time: t };
      batches.push(current);
    }
  }
  if (batches.length === 0) return null;

  const latestBatch = batches[0];
  const prevBatch = batches.length >= 2 ? batches[1] : null;

  const buildRanks = (batch) => {
    const m = new Map();
    if (!batch) return m;
    batch.records.forEach(r => {
      const ideaId = Array.isArray(r.fields.idea) ? r.fields.idea[0] : null;
      if (ideaId) m.set(ideaId, { rank: r.fields.rank, score: r.fields.score });
    });
    return m;
  };

  const fmt = (t) => {
    const d = new Date(t);
    return d.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  return {
    date: fmt(latestBatch.time),
    dateRaw: new Date(latestBatch.time).toISOString().slice(0, 10),
    ranksByIdea: buildRanks(latestBatch),
    prevDate: prevBatch ? fmt(prevBatch.time) : null,
    prevRanksByIdea: buildRanks(prevBatch)
  };
}

// Crée un snapshot pour aujourd'hui à partir d'un classement actuel.
// snapshotEntries = [{ ideaId, rank, score }, ...]
export async function createSnapshot(snapshotEntries) {
  const today = new Date().toISOString().slice(0, 10);
  // Airtable accepte 10 records max par requête
  const chunks = [];
  for (let i = 0; i < snapshotEntries.length; i += 10) {
    chunks.push(snapshotEntries.slice(i, i + 10));
  }
  for (const chunk of chunks) {
    await airtableFetch(TABLES.SNAPSHOTS, {
      method: 'POST',
      body: JSON.stringify({
        records: chunk.map(e => ({
          fields: {
            idea: [e.ideaId],
            rank: e.rank,
            score: e.score,
            snapshot_date: today
          }
        }))
      })
    });
  }
}

// ──────────────────────────── SETTINGS ────────────────────────────
// Table Settings : un seul record avec les champs release_day (Number 0-6, 0=dimanche)
// et release_hour (Number 0-23). Si la table n'existe pas ou est vide → defaults.

export async function fetchSettings() {
  try {
    const records = await fetchAllRecords(TABLES.SETTINGS);
    if (records.length === 0) return { ...DEFAULT_SETTINGS, _recordId: null };
    const r = records[0];
    return {
      release_day: r.fields.release_day ?? DEFAULT_SETTINGS.release_day,
      release_hour: r.fields.release_hour ?? DEFAULT_SETTINGS.release_hour,
      vote_cutoff_hour: r.fields.vote_cutoff_hour ?? DEFAULT_SETTINGS.vote_cutoff_hour,
      _recordId: r.id
    };
  } catch (err) {
    console.warn('[Settings] indisponibles, utilisation des defaults', err.message);
    return { ...DEFAULT_SETTINGS, _recordId: null };
  }
}

// Tente l'opération en retirant les champs rejetés un par un.
// Renvoie { stripped: [noms des champs retirés] } pour qu'on puisse prévenir l'utilisateur.
async function airtableFetchSmartRetry(table, method, payload, attempt = 0) {
  if (attempt > 5) throw new Error('Trop de retries Airtable');
  try {
    await airtableFetch(table, { method, body: JSON.stringify(payload) });
    return { stripped: [] };
  } catch (err) {
    const msg = String(err.message);
    if (!msg.includes('422')) throw err;
    // Cherche un nom de champ dans le message d'erreur Airtable
    const match = msg.match(/(?:Unknown field name|invalid)[:\s]+"?([\w.-]+)"?/i);
    if (!match) throw err;
    const fieldToStrip = match[1];
    const recs = payload.records || [];
    let foundIn = false;
    recs.forEach(r => {
      if (r.fields && fieldToStrip in r.fields) {
        delete r.fields[fieldToStrip];
        foundIn = true;
      }
    });
    if (!foundIn) throw err;
    console.warn(`[Airtable] Champ rejeté → on retire "${fieldToStrip}" et on retente`);
    const result = await airtableFetchSmartRetry(table, method, payload, attempt + 1);
    return { stripped: [fieldToStrip, ...result.stripped] };
  }
}

export async function updateSettings({ release_day, release_hour, vote_cutoff_hour }) {
  const fields = {};
  if (release_day != null) fields.release_day = Number(release_day);
  if (release_hour != null) fields.release_hour = Number(release_hour);
  if (vote_cutoff_hour != null) fields.vote_cutoff_hour = Number(vote_cutoff_hour);
  const records = await fetchAllRecords(TABLES.SETTINGS);
  let result;
  if (records.length > 0) {
    result = await airtableFetchSmartRetry(TABLES.SETTINGS, 'PATCH', {
      records: [{ id: records[0].id, fields }]
    });
  } else {
    result = await airtableFetchSmartRetry(TABLES.SETTINGS, 'POST', {
      records: [{ fields }]
    });
  }
  return result; // { stripped: [...] }
}

// Auto-snapshot : crée le snapshot du jour si :
//  - on est le jour du cycle, après l'heure de fin des votes (vote_cutoff_hour)
//  - aucun snapshot pour aujourd'hui n'existe encore
// On snapshote à vote_cutoff_hour (et non release_hour) parce que c'est à ce
// moment que les votes se figent — rien ne bouge entre cutoff et release.
// Appelé au chargement du leaderboard. Race-safe pour usage interne low-traffic.
export async function maybeAutoSnapshot(rankedIdeas) {
  try {
    const settings = await fetchSettings();
    const now = new Date();
    if (now.getDay() !== settings.release_day) return false;
    if (now.getHours() < settings.vote_cutoff_hour) return false;
    const today = now.toISOString().slice(0, 10);
    const existing = await fetchLatestSnapshot();
    // On compare uniquement la date (pas l'heure) pour ne pas créer 2 snapshots auto le même jour
    if (existing?.dateRaw === today) return false;
    if (!rankedIdeas || rankedIdeas.length === 0) return false;
    const entries = rankedIdeas.map(i => ({ ideaId: i.id, rank: i.rank, score: i.score }));
    await createSnapshot(entries);
    return true;
  } catch (err) {
    console.warn('Auto-snapshot a échoué', err.message);
    return false;
  }
}

// Publie immédiatement toutes les idées dont release_date > maintenant.
// Utile en phase de test : passe la date de publication à "il y a 1 minute"
// (légèrement dans le passé pour être sûr que isIdeaVisible = true).
export async function publishAllPendingIdeas() {
  const ideas = await fetchAllRecords(TABLES.IDEAS);
  const now = new Date();
  const pending = ideas.filter(r => {
    const rd = r.fields.release_date;
    return rd && new Date(rd) > now;
  });
  if (pending.length === 0) return { count: 0 };
  const publishedAt = new Date(now.getTime() - 60_000).toISOString();
  // Airtable : 10 records max par PATCH
  for (let i = 0; i < pending.length; i += 10) {
    const chunk = pending.slice(i, i + 10);
    await airtableFetch(TABLES.IDEAS, {
      method: 'PATCH',
      body: JSON.stringify({
        records: chunk.map(r => ({ id: r.id, fields: { release_date: publishedAt } }))
      })
    });
  }
  return { count: pending.length };
}
