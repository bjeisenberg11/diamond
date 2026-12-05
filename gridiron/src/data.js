// Data access: static JSON files built by tools/build_data.py, served next to the app.
const BASE = './data/';
const mem = new Map();
let metaV = '';

async function getJSON(path, { fresh = false } = {}) {
  const key = path;
  if (!fresh && mem.has(key)) return mem.get(key);
  const url = BASE + path + (metaV ? `?v=${metaV}` : '') + (fresh ? `${metaV ? '&' : '?'}t=${Date.now()}` : '');
  const p = fetch(url, { cache: fresh ? 'no-store' : 'default' }).then((r) => {
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  });
  mem.set(key, p);
  p.catch(() => mem.delete(key));
  return p;
}

export const health = {}; // source -> { ok, at, err }
function track(name, p) {
  return p.then(
    (v) => { health[name] = { ok: true, at: Date.now() }; return v; },
    (e) => { health[name] = { ok: false, at: Date.now(), err: String(e.message || e) }; throw e; },
  );
}

export async function loadMeta(fresh = false) {
  const m = await track('meta', getJSON('meta.json', { fresh: true }));
  if (m.v !== metaV) { if (metaV) mem.clear(); metaV = m.v; }
  return m;
}

const rowsToObjs = (t) => t.rows.map((r) => { const o = {}; t.cols.forEach((c, i) => { o[c] = r[i]; }); return o; });

let indexP = null;
export function loadIndex() {
  if (!indexP) {
    indexP = track('players', getJSON('players.json')).then((rows) => {
      const byId = new Map();
      const list = rows.map(([id, n, p, t, f, l, a]) => {
        const e = { id, name: n, pos: p || '', team: t || '', first: f, last: l, active: !!a, key: norm(n) };
        byId.set(id, e); return e;
      });
      return { list, byId };
    });
    indexP.catch(() => { indexP = null; });
  }
  return indexP;
}

export const loadSeason = (y) => track('season', getJSON(`s/${y}.json`)).then((t) => (t.__o ||= rowsToObjs(t)));
export const loadLast4 = () => track('season', getJSON('l4.json')).then((t) => { t.__o ||= rowsToObjs(t); return t; });
export const loadTeams = (y) => track('teams', getJSON(`t/${y}.json`));
export const loadHof = () => track('hof', getJSON('hof.json'));

const shardOf = (id) => (parseInt(String(id).replace(/\D/g, '').slice(-2) || '0', 10) % 64);
// career shards hold completed seasons; the current season comes from its season file
export async function loadCareer(id, season) {
  const [t, cur] = await Promise.all([track('career', getJSON(`c/${shardOf(id)}.json`)), season ? loadSeason(season).catch(() => []) : []]);
  const rows = (t.players[id] || []).map((r) => { const o = {}; t.cols.forEach((c, i) => { o[c] = r[i]; }); return o; })
    .filter((r) => !season || r.season < season);
  for (const r of cur) if (r.id === id) rows.push(r);
  return { rows, info: (t.info && t.info[id]) || {} };
}

export function norm(s) {
  return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

export function search(index, q, limit = 8) {
  const k = norm(q);
  if (k.length < 2) return [];
  const parts = k.split(' ');
  const hits = [];
  for (const e of index.list) {
    if (!parts.every((p) => e.key.includes(p))) continue;
    const starts = e.key.startsWith(k) || e.key.split(' ').some((w) => w.startsWith(parts[0]));
    hits.push([e, (e.active ? 0 : 2) + (starts ? 0 : 1) - e.last / 1e4]);
  }
  hits.sort((a, b) => a[1] - b[1]);
  return hits.slice(0, limit).map((h) => h[0]);
}

// recent players, kept per viewer
export function recent(add) {
  let r = [];
  try { r = JSON.parse(localStorage.getItem('dfb.recent') || '[]'); } catch (e) { /* storage off */ }
  if (add) {
    r = [add, ...r.filter((x) => x !== add)].slice(0, 8);
    try { localStorage.setItem('dfb.recent', JSON.stringify(r)); } catch (e) { /* storage off */ }
  }
  return r;
}

// week-by-week game logs (one row per game played), oldest first
const expand = (cols, r) => { const o = { season: r[0], week: r[1], games: 1 }; const v = r[2]; for (let i = 0; i < v.length; i += 2) o[cols[v[i]]] = v[i + 1]; return o; };
export async function loadGames(id, season) {
  const [g, w] = await Promise.all([track('games', getJSON(`g/${shardOf(id)}.json`)), season ? track('games', getJSON(`w/${season}.json`)).catch(() => null) : null]);
  const rows = (g.players[id] || []).map((r) => expand(g.cols, r));
  if (w && w.players[id]) for (const r of w.players[id]) rows.push(expand(w.cols, r));
  rows.sort((a, b) => a.season - b.season || a.week - b.week);
  return rows;
}
