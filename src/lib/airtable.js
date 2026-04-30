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
  SNAPSHOTS: 'RankSnapshots'
};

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
    throw new Error(`Erreur Airtable: ${response.status} ${response.statusText}`);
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
  return res.records[0];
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
    let stripped = false;
    optionalFields.forEach(f => { if (f in minimal) { delete minimal[f]; stripped = true; } });
    if (!stripped) throw err;
    console.warn(`[Airtable] 422 sur ${table} — retente sans : ${optionalFields.join(', ')}`);
    return airtableFetch(table, {
      method: 'POST',
      body: JSON.stringify({ records: [{ fields: minimal }] })
    });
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
    let stripped = false;
    optionalFields.forEach(f => { if (f in minimal) { delete minimal[f]; stripped = true; } });
    if (!stripped) throw err;
    console.warn(`[Airtable] 422 sur ${table} — retente sans : ${optionalFields.join(', ')}`);
    return airtableFetch(table, {
      method: 'PATCH',
      body: JSON.stringify({ records: [{ id, fields: minimal }] })
    });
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

export async function fetchLatestSnapshot() {
  const records = await fetchAllRecords(TABLES.SNAPSHOTS);
  if (records.length === 0) return null;
  // Récupère la date la plus récente
  const dates = records.map(r => r.fields.snapshot_date).filter(Boolean).sort();
  if (dates.length === 0) return null;
  const latestDate = dates[dates.length - 1];
  const latestRecords = records.filter(r => r.fields.snapshot_date === latestDate);
  const ranksByIdea = new Map();
  latestRecords.forEach(r => {
    const ideaId = Array.isArray(r.fields.idea) ? r.fields.idea[0] : null;
    if (ideaId) {
      ranksByIdea.set(ideaId, {
        rank: r.fields.rank,
        score: r.fields.score
      });
    }
  });
  return { date: latestDate, ranksByIdea };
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
