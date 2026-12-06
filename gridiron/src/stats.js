// Stat definitions, aggregation, percentiles and "what stands out" reads.
const n = (v) => (v == null || v === '' || Number.isNaN(+v) ? 0 : +v);
const div = (a, b) => (b ? a / b : null);

export const SUM_EXCLUDE = new Set(['id', 'season', 'team', 'pos', 'passing_cpoe', 'target_share', 'air_yards_share', 'wopr', 'fg_long']);

// combine season rows into one line (career, or a multi-season span)
let GAPS = { targets: new Set(), air: new Set(), cpoe: new Set() };
export function setGaps(g) { if (g) GAPS = { targets: new Set(g.targets || []), air: new Set(g.air || []), cpoe: new Set(g.cpoe || []) }; }
export function aggregate(rows) {
  if (!rows.length) return null;
  const t = { seasons: rows.length, first: rows[0].season, last: rows[rows.length - 1].season };
  for (const r of rows) for (const k in r) if (!SUM_EXCLUDE.has(k)) t[k] = n(t[k]) + n(r[k]);
  const att = rows.reduce((a, r) => a + n(r.attempts), 0);
  t.passing_cpoe = att ? rows.reduce((a, r) => a + n(r.passing_cpoe) * n(r.attempts), 0) / att : null;
  const g = rows.reduce((a, r) => a + n(r.games), 0);
  for (const k of ['target_share', 'air_yards_share', 'wopr']) t[k] = g ? rows.reduce((a, r) => a + n(r[k]) * n(r.games), 0) / g : null;
  t.fg_long = Math.max(0, ...rows.map((r) => n(r.fg_long)));
  t.team = rows[rows.length - 1].team; t.pos = rows[rows.length - 1].pos;
  // seasons where the source has no targets, air yards or CPOE: show a dash rather than a wrong number
  const hit = (set) => rows.some((r) => set.has(+r.season));
  t.__gaps = [];
  if (hit(GAPS.targets)) { t.targets = null; t.target_share = null; t.wopr = null; t.__gaps.push('targets'); }
  if (hit(GAPS.air)) { t.receiving_air_yards = null; t.passing_air_yards = null; t.air_yards_share = null; t.wopr = null; t.__gaps.push('air yards'); }
  if (hit(GAPS.cpoe)) { t.passing_cpoe = null; t.__gaps.push('CPOE'); }
  return t;
}

// QB Score: adjusted EPA per dropback and CPOE, weighted by how well each predicts next season's
// adjusted EPA (fit in tools/qbpbp.py on every data build). 75 = average qualifying season, 8 points = 1 SD.
let QBS = null;
export function setQbs(q) { if (q) QBS = q; }
const aepadb = (r) => (n(r.qb_aw) > 0 ? n(r.qb_aepa) / n(r.qb_aw) : null);
const noCpoe = (r) => r.passing_cpoe == null || (r.season != null && GAPS.cpoe.has(+r.season));
export function qbScore(r) {
  const e = aepadb(r); if (e == null || !QBS) return null;
  const m = noCpoe(r) ? QBS.epa : QBS.full;
  const c = noCpoe(r) ? m.w[0] * e : m.w[0] * e + m.w[1] * n(r.passing_cpoe);
  return QBS.scale[0] + QBS.scale[1] * (c - m.mean) / m.sd;
}

const rating = (r) => {
  const a = n(r.attempts); if (!a) return null;
  const c = (x) => Math.max(0, Math.min(2.375, x));
  return ((c((n(r.completions) / a - 0.3) * 5) + c((n(r.passing_yards) / a - 3) * 0.25) + c((n(r.passing_tds) / a) * 20) + c(2.375 - (n(r.passing_interceptions) / a) * 25)) / 6) * 100;
};
const dropbacks = (r) => n(r.attempts) + n(r.sacks_suffered);
const tackles = (r) => n(r.def_tackles_solo) + n(r.def_tackle_assists) + n(r.def_tackles_with_assist);

// f: formatter id. dir: 1 higher is better, -1 lower is better, 0 neutral.
export const GROUPS = {
  pass: {
    label: 'Passing', vol: (r) => n(r.attempts), min: (w) => 12 * w, vlabel: 'attempts',
    std: [
      ['g', 'G', (r) => n(r.games), 'int', 0],
      ['cmp', 'Cmp', (r) => n(r.completions), 'int', 1],
      ['att', 'Att', (r) => n(r.attempts), 'int', 1],
      ['cmppct', 'Cmp%', (r) => div(n(r.completions), n(r.attempts)), 'pct', 1],
      ['pyds', 'Yds', (r) => n(r.passing_yards), 'int', 1],
      ['ptd', 'TD', (r) => n(r.passing_tds), 'int', 1],
      ['int', 'INT', (r) => n(r.passing_interceptions), 'int', -1],
      ['ypa', 'Y/A', (r) => div(n(r.passing_yards), n(r.attempts)), 'd1', 1],
      ['anya', 'ANY/A', (r) => div(n(r.passing_yards) + 20 * n(r.passing_tds) - 45 * n(r.passing_interceptions) - n(r.sack_yards_lost), dropbacks(r)), 'd2', 1],
      ['rate', 'Rate', rating, 'd1', 1],
      ['tdpct', 'TD%', (r) => div(n(r.passing_tds), n(r.attempts)), 'pct', 1],
      ['intpct', 'INT%', (r) => div(n(r.passing_interceptions), n(r.attempts)), 'pct', -1],
      ['sk', 'Sacks', (r) => n(r.sacks_suffered), 'int', -1],
      ['pypg', 'Yds/G', (r) => div(n(r.passing_yards), n(r.games)), 'd1', 1],
    ],
    adv: [
      ['qbs', 'QB Score', qbScore, 'd1', 1],
      ['aepadb', 'Adj EPA/db', aepadb, 'd3s', 1],
      ['epadb', 'EPA/dropback', (r) => div(n(r.passing_epa), dropbacks(r)), 'd3s', 1],
      ['pepa', 'Pass EPA', (r) => n(r.passing_epa), 'd1s', 1],
      ['cpoe', 'CPOE', (r) => (r.passing_cpoe == null ? null : n(r.passing_cpoe) / 100), 'pcts', 1],
      ['adot', 'aDOT', (r) => div(n(r.passing_air_yards), n(r.attempts)), 'd1', 0],
      ['yacpct', 'YAC share', (r) => div(n(r.passing_yards_after_catch), n(r.passing_yards)), 'pct', 0],
      ['pacr', 'PACR', (r) => div(n(r.passing_yards), n(r.passing_air_yards)), 'd2', 1],
      ['p1d', '1st-down rate', (r) => div(n(r.passing_first_downs), n(r.attempts)), 'pct', 1],
      ['p20', 'Big-play rate', (r) => div(n(r.passing_20), n(r.attempts)), 'pct', 1],
      ['skpct', 'Sack rate', (r) => div(n(r.sacks_suffered), dropbacks(r)), 'pct', -1],
      ['qbrepa', 'Rush EPA', (r) => n(r.rushing_epa), 'd1s', 1],
    ],
  },
  rush: {
    label: 'Rushing', vol: (r) => n(r.carries), min: (w) => 6 * w, vlabel: 'carries',
    std: [
      ['g', 'G', (r) => n(r.games), 'int', 0],
      ['car', 'Carries', (r) => n(r.carries), 'int', 1],
      ['ryds', 'Yds', (r) => n(r.rushing_yards), 'int', 1],
      ['ypc', 'Y/C', (r) => div(n(r.rushing_yards), n(r.carries)), 'd1', 1],
      ['rtd', 'TD', (r) => n(r.rushing_tds), 'int', 1],
      ['rypg', 'Yds/G', (r) => div(n(r.rushing_yards), n(r.games)), 'd1', 1],
      ['r1d', '1st downs', (r) => n(r.rushing_first_downs), 'int', 1],
      ['r10', '10+ yd runs', (r) => n(r.rushing_10), 'int', 1],
      ['rfl', 'Fumbles lost', (r) => n(r.rushing_fumbles_lost), 'int', -1],
      ['rec', 'Receptions', (r) => n(r.receptions), 'int', 1],
      ['recyds', 'Rec yds', (r) => n(r.receiving_yards), 'int', 1],
      ['scrim', 'Scrimmage yds', (r) => n(r.rushing_yards) + n(r.receiving_yards), 'int', 1],
      ['totd', 'Total TD', (r) => n(r.rushing_tds) + n(r.receiving_tds), 'int', 1],
    ],
    adv: [
      ['epac', 'EPA/carry', (r) => div(n(r.rushing_epa), n(r.carries)), 'd3s', 1],
      ['repa', 'Rush EPA', (r) => n(r.rushing_epa), 'd1s', 1],
      ['r1dr', '1st-down rate', (r) => div(n(r.rushing_first_downs), n(r.carries)), 'pct', 1],
      ['rexp', 'Explosive rate', (r) => div(n(r.rushing_10), n(r.carries)), 'pct', 1],
      ['r20r', '20+ yd rate', (r) => div(n(r.rushing_20), n(r.carries)), 'pct', 1],
      ['rtdr', 'TD rate', (r) => div(n(r.rushing_tds), n(r.carries)), 'pct', 1],
      ['rbtgt', 'Target share', (r) => (r.target_share == null ? null : n(r.target_share)), 'pct', 1],
      ['recepa', 'Rec EPA', (r) => n(r.receiving_epa), 'd1s', 1],
      ['pprg', 'PPR pts/G', (r) => div(n(r.fantasy_points_ppr), n(r.games)), 'd1', 1],
    ],
  },
  rec: {
    label: 'Receiving', vol: (r) => n(r.targets), min: (w) => 3 * w, vlabel: 'targets',
    std: [
      ['g', 'G', (r) => n(r.games), 'int', 0],
      ['tgt', 'Targets', (r) => (r.targets == null ? null : n(r.targets)), 'int', 1],
      ['rec', 'Rec', (r) => n(r.receptions), 'int', 1],
      ['recyds', 'Yds', (r) => n(r.receiving_yards), 'int', 1],
      ['rectd', 'TD', (r) => n(r.receiving_tds), 'int', 1],
      ['ypr', 'Y/R', (r) => div(n(r.receiving_yards), n(r.receptions)), 'd1', 1],
      ['ypt', 'Y/Tgt', (r) => div(n(r.receiving_yards), n(r.targets)), 'd1', 1],
      ['catch', 'Catch%', (r) => div(n(r.receptions), n(r.targets)), 'pct', 1],
      ['recypg', 'Yds/G', (r) => div(n(r.receiving_yards), n(r.games)), 'd1', 1],
      ['rec1d', '1st downs', (r) => n(r.receiving_first_downs), 'int', 1],
      ['rec20', '20+ yd catches', (r) => n(r.receiving_20), 'int', 1],
      ['recfl', 'Fumbles lost', (r) => n(r.receiving_fumbles_lost), 'int', -1],
    ],
    adv: [
      ['epat', 'EPA/target', (r) => div(n(r.receiving_epa), n(r.targets)), 'd3s', 1],
      ['recepa', 'Rec EPA', (r) => n(r.receiving_epa), 'd1s', 1],
      ['tshare', 'Target share', (r) => (r.target_share == null ? null : n(r.target_share)), 'pct', 1],
      ['ashare', 'Air yards share', (r) => (r.air_yards_share == null ? null : n(r.air_yards_share)), 'pct', 1],
      ['wopr', 'WOPR', (r) => (r.wopr == null ? null : n(r.wopr)), 'd3', 1],
      ['racr', 'RACR', (r) => div(n(r.receiving_yards), n(r.receiving_air_yards)), 'd2', 1],
      ['radot', 'aDOT', (r) => div(n(r.receiving_air_yards), n(r.targets)), 'd1', 0],
      ['yacr', 'YAC/rec', (r) => div(n(r.receiving_yards_after_catch), n(r.receptions)), 'd1', 1],
      ['rec1dr', '1st-down rate', (r) => div(n(r.receiving_first_downs), n(r.targets)), 'pct', 1],
      ['pprg', 'PPR pts/G', (r) => div(n(r.fantasy_points_ppr), n(r.games)), 'd1', 1],
    ],
  },
  def: {
    label: 'Defense', vol: (r) => n(r.games) * (tackles(r) + n(r.def_sacks) + n(r.def_pass_defended) > 0 ? 1 : 0), min: (w) => Math.ceil(w / 2), vlabel: 'games',
    std: [
      ['g', 'G', (r) => n(r.games), 'int', 0],
      ['tkl', 'Tackles', tackles, 'int', 1],
      ['solo', 'Solo', (r) => n(r.def_tackles_solo), 'int', 1],
      ['tfl', 'TFL', (r) => n(r.def_tackles_for_loss), 'd1', 1],
      ['sacks', 'Sacks', (r) => n(r.def_sacks), 'd1', 1],
      ['qbh', 'QB hits', (r) => n(r.def_qb_hits), 'int', 1],
      ['dint', 'INT', (r) => n(r.def_interceptions), 'int', 1],
      ['pd', 'Passes def', (r) => n(r.def_pass_defended), 'int', 1],
      ['ff', 'Forced fum', (r) => n(r.def_fumbles_forced), 'int', 1],
      ['fr', 'Fum rec', (r) => n(r.fumble_recovery_opp), 'int', 1],
      ['dtd', 'Def TD', (r) => n(r.def_tds), 'int', 1],
    ],
    adv: [
      ['tklg', 'Tackles/G', (r) => div(tackles(r), n(r.games)), 'd1', 1],
      ['sackg', 'Sacks/G', (r) => div(n(r.def_sacks), n(r.games)), 'd2', 1],
      ['press', 'Hits+sacks/G', (r) => div(n(r.def_qb_hits) + n(r.def_sacks), n(r.games)), 'd2', 1],
      ['sackconv', 'Sack share of hits', (r) => div(n(r.def_sacks), n(r.def_qb_hits)), 'pct', 0],
      ['tflg', 'TFL/G', (r) => div(n(r.def_tackles_for_loss), n(r.games)), 'd2', 1],
      ['take', 'Takeaways', (r) => n(r.def_interceptions) + n(r.fumble_recovery_opp), 'int', 1],
      ['ballg', 'Ball plays/G', (r) => div(n(r.def_interceptions) + n(r.def_pass_defended), n(r.games)), 'd2', 1],
      ['splash', 'Splash plays/G', (r) => div(n(r.def_tackles_for_loss) + n(r.def_sacks) + n(r.def_interceptions) + n(r.def_fumbles_forced) + n(r.def_pass_defended), n(r.games)), 'd2', 1],
    ],
  },
  kick: {
    label: 'Kicking', vol: (r) => n(r.fg_att), min: (w) => w, vlabel: 'field goal tries',
    std: [
      ['g', 'G', (r) => n(r.games), 'int', 0],
      ['fgm', 'FG made', (r) => n(r.fg_made), 'int', 1],
      ['fga', 'FG att', (r) => n(r.fg_att), 'int', 0],
      ['fgpct', 'FG%', (r) => div(n(r.fg_made), n(r.fg_att)), 'pct', 1],
      ['fglong', 'Long', (r) => n(r.fg_long) || null, 'int', 1],
      ['fg50', '50+ made', (r) => n(r.fg_made_50_59) + n(r.fg_made_60_), 'int', 1],
      ['patpct', 'PAT%', (r) => div(n(r.pat_made), n(r.pat_att)), 'pct', 1],
      ['gw', 'Game-winners', (r) => n(r.gwfg_made), 'int', 1],
    ],
    adv: [
      ['fg50pct', '50+ FG%', (r) => div(n(r.fg_made_50_59) + n(r.fg_made_60_), n(r.fg_made_50_59) + n(r.fg_made_60_) + n(r.fg_missed_50_59) + n(r.fg_missed_60_)), 'pct', 1],
      ['fg40pct', '40-49 FG%', (r) => div(n(r.fg_made_40_49), n(r.fg_made_40_49) + n(r.fg_missed_40_49)), 'pct', 1],
      ['fg50share', 'Long-try share', (r) => div(n(r.fg_made_50_59) + n(r.fg_made_60_) + n(r.fg_missed_50_59) + n(r.fg_missed_60_), n(r.fg_att)), 'pct', 0],
      ['kpts', 'Points/G', (r) => div(3 * n(r.fg_made) + n(r.pat_made), n(r.games)), 'd1', 1],
    ],
  },
  punt: {
    label: 'Punting', vol: (r) => n(r.pt_att), min: (w) => 2 * w, vlabel: 'punts',
    std: [
      ['g', 'G', (r) => n(r.games), 'int', 0],
      ['punts', 'Punts', (r) => n(r.pt_att), 'int', 0],
      ['pavg', 'Avg', (r) => div(n(r.pt_yards), n(r.pt_att)), 'd1', 1],
      ['pnet', 'Net avg', (r) => div(n(r.pt_net_yards), n(r.pt_att)), 'd1', 1],
      ['pin20', 'Inside 20', (r) => n(r.pt_inside_20), 'int', 1],
    ],
    adv: [
      ['pin20pct', 'Inside-20 rate', (r) => div(n(r.pt_inside_20), n(r.pt_att)), 'pct', 1],
      ['ptb', 'Touchback rate', (r) => div(n(r.pt_touchback), n(r.pt_att)), 'pct', -1],
      ['pgap', 'Gross-net gap', (r) => div(n(r.pt_yards) - n(r.pt_net_yards), n(r.pt_att)), 'd1', -1],
    ],
  },
};
export const GROUP_ORDER = ['pass', 'rush', 'rec', 'def', 'kick', 'punt'];
export function stat(group, key) {
  const g = GROUPS[group];
  return [...g.std, ...g.adv].find((s) => s[0] === key);
}

const POS_GROUP = { QB: 'pass', RB: 'rush', FB: 'rush', HB: 'rush', WR: 'rec', TE: 'rec', K: 'kick', PK: 'kick', P: 'punt' };
export function defaultGroup(pos, line) {
  if (POS_GROUP[pos]) return POS_GROUP[pos];
  if (line) { // pick the group with the most activity
    const order = GROUP_ORDER.map((g) => [g, GROUPS[g].vol(line) / (GROUPS[g].min(1) || 1)]).sort((a, b) => b[1] - a[1]);
    if (order[0][1] > 0) return order[0][0];
  }
  return 'def';
}
export const groupsWithData = (line) => GROUP_ORDER.filter((g) => line && GROUPS[g].vol(line) > 0);

export function fmt(v, f) {
  if (v == null || Number.isNaN(v) || !Number.isFinite(v)) return '—';
  const sign = (x) => (x > 0 ? '+' : x < 0 ? '−' : '');
  switch (f) {
    case 'int': return Math.round(v).toLocaleString();
    case 'd1': return v.toFixed(1);
    case 'd2': return v.toFixed(2);
    case 'd3': return v.toFixed(3);
    case 'pct': return (v * 100).toFixed(1) + '%';
    case 'pcts': return sign(v) + Math.abs(v * 100).toFixed(1) + '%';
    case 'd1s': return sign(v) + Math.abs(v).toFixed(1);
    case 'd3s': return sign(v) + Math.abs(v).toFixed(3);
    default: return String(v);
  }
}

// percentile pool: qualified players in a season (or last-4 window)
export function pool(rows, group, weeks) {
  const g = GROUPS[group]; const min = g.min(weeks);
  return rows.filter((r) => g.vol(r) >= min && (group !== 'def' || /^(DL|LB|DB|DE|DT|NT|CB|S|SS|FS|OLB|ILB|MLB|EDGE|SAF)$/.test(r.pos || '')));
}
export function percentile(poolRows, s, v) {
  if (v == null) return null;
  const vals = poolRows.map((r) => s[2](r)).filter((x) => x != null && Number.isFinite(x));
  if (vals.length < 8) return null;
  let below = 0, eq = 0;
  for (const x of vals) { if (x < v) below++; else if (x === v) eq++; }
  let p = (below + eq / 2) / vals.length;
  if (s[4] === -1) p = 1 - p;
  return Math.round(p * 100);
}
export const tier = (p) => (p == null ? 'mid' : p >= 90 ? 'elite' : p >= 65 ? 'good' : p >= 35 ? 'mid' : 'low');
export function median(poolRows, s) {
  const v = poolRows.map((r) => s[2](r)).filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : null;
}

// "What stands out": pairs of related stats that disagree, explained by mechanism.
const READS = {
  pass: [
    (L, P) => {
      const q = P('qbs'), r = P('rate'), a = P('aepadb'), e = P('epadb');
      if (q == null || r == null) return null;
      if (a != null && e != null && e - a >= 30) return [`Context is flattering his numbers.`, `Raw EPA per dropback ranks ${ord(e)}, but adjusted for opponents and garbage time it's ${ord(a)}. A soft schedule or late stats with the game decided are doing some of the work.`];
      if (a != null && e != null && a - e >= 30) return [`Better than his raw numbers.`, `Adjusted for opponents and garbage time, his EPA per dropback ranks ${ord(a)} against ${ord(e)} raw. He's been producing against tough defenses or in close games.`];
      if (q - r >= 35) return [`QB Score likes him more than passer rating does.`, `QB Score ranks ${ord(q)}, passer rating ${ord(r)}. Passer rating ignores sacks, scrambles and situation; his value is showing up in the parts it misses.`];
      if (r - q >= 35) return [`Passer rating overstates him.`, `Passer rating ranks ${ord(r)} but QB Score only ${ord(q)}. Completions that don't move the chains, sacks, or production against weak defenses can lift rating without adding much value.`];
      return null;
    },
    (L, P) => {
      const c = P('cpoe'), e = P('epadb'), a = L('adot');
      if (c == null || e == null) return null;
      if (c - e >= 35) return [`Accurate, but not moving the ball.`, `His completion rate over expected sits at the ${ord(c)} percentile while EPA per dropback is only ${ord(e)}. With an aDOT of ${fmt(a.v, 'd1')} yards against a ${fmt(a.m, 'd1')} median, he is completing short throws that don't gain much.`];
      if (e - c >= 35) return [`Producing more than his accuracy suggests.`, `EPA per dropback ranks ${ord(e)} but completion over expected only ${ord(c)}. The value is coming from depth and big plays (aDOT ${fmt(a.v, 'd1')}) rather than a high hit rate, which tends to swing more week to week.`];
      return null;
    },
    (L, P) => {
      const t = L('tdpct'), y = P('ypa'), tp = P('tdpct');
      if (tp == null || y == null || tp - y < 40) return null;
      return [`Touchdowns running ahead of yardage.`, `His TD rate (${fmt(t.v, 'pct')}, ${ord(tp)} percentile) is well above what his ${ord(y)}-percentile yards per attempt usually produce. Touchdown rate is one of the least stable passing stats; expect it to drift toward his efficiency.`];
    },
    (L, P) => {
      const s = P('skpct'), e = P('epadb');
      if (s == null || e == null || s > 20) return null;
      return [`Sacks are costing him.`, `He's in the ${ord(s)} percentile for avoiding sacks (sack rate ${fmt(L('skpct').v, 'pct')}). Sacks count against EPA per dropback, so cutting them would lift his efficiency directly.`];
    },
  ],
  rush: [
    (L, P) => {
      const y = P('ypc'), e = P('epac'), x = L('rexp');
      if (y == null || e == null) return null;
      if (y - e >= 35) return [`Yards come in bursts.`, `Yards per carry ranks ${ord(y)} but EPA per carry only ${ord(e)}. ${fmt(x.v, 'pct')} of his runs go for 10+ (median ${fmt(x.m, 'pct')}); the long runs lift the average while frequent stuffs drag down value per play.`];
      if (e - y >= 35) return [`Efficient without the long runs.`, `EPA per carry ranks ${ord(e)} even though yards per carry is only ${ord(y)}. He's converting first downs and short-yardage carries (1st-down rate ${fmt(L('r1dr').v, 'pct')}), which are worth more than raw yards suggest.`];
      return null;
    },
    (L, P) => {
      const t = P('rtdr'), y = P('ypc');
      if (t == null || y == null || t - y < 45) return null;
      return [`Touchdown-heavy.`, `His TD rate per carry is ${ord(t)} percentile against ${ord(y)} for yards per carry. That usually reflects goal-line usage more than skill, and it moves with the offense around him.`];
    },
  ],
  rec: [
    (L, P) => {
      const s = P('tshare'), e = P('epat');
      if (s == null || e == null) return null;
      if (s - e >= 40) return [`Volume over efficiency.`, `He draws a ${fmt(L('tshare').v, 'pct')} target share (${ord(s)} percentile) but EPA per target is ${ord(e)}. The offense runs through him; each look isn't producing much.`];
      if (e - s >= 40) return [`Efficient on limited looks.`, `EPA per target ranks ${ord(e)} on only a ${fmt(L('tshare').v, 'pct')} target share. More volume would test whether that rate holds.`];
      return null;
    },
    (L, P) => {
      const a = L('radot'), y = P('yacr'), c = P('catch');
      if (y == null || c == null) return null;
      if (y >= 85) return [`Damage after the catch.`, `${fmt(L('yacr').v, 'd1')} yards after the catch per reception (${ord(y)} percentile) on a ${fmt(a.v, 'd1')}-yard aDOT. Much of his production is created after the ball arrives.`];
      if (a.v != null && a.m != null && a.v > a.m * 1.3 && c <= 30) return [`Deep target, lower catch rate.`, `An aDOT of ${fmt(a.v, 'd1')} (median ${fmt(a.m, 'd1')}) explains a ${ord(c)}-percentile catch rate; deep throws are completed less often by design.`];
      return null;
    },
  ],
  def: [
    (L, P) => {
      const s = L('sacks'), h = L('qbh'), r = L('sackconv');
      if (s.v == null || h.v == null || s.v < 5 || r.v == null || r.m == null) return null;
      if (r.v > r.m * 1.6) return [`Sacks ahead of pressure.`, `${fmt(s.v, 'd1')} sacks on ${fmt(h.v, 'int')} QB hits. Turning ${fmt(r.v, 'pct')} of hits into sacks is well above the ${fmt(r.m, 'pct')} median, and that ratio tends to come back down.`];
      return null;
    },
    (L, P) => {
      const b = P('ballg'), i = L('dint');
      if (b == null || i.v == null) return null;
      if (b >= 85 && i.v <= 1) return [`Interceptions due.`, `He's ${ord(b)} percentile in passes defended plus interceptions per game but has ${i.v} INT. Getting hands on balls this often tends to turn into picks.`];
      return null;
    },
  ],
  kick: [], punt: [],
};
const ord = (p) => { const s = ['th', 'st', 'nd', 'rd'], v = p % 100; return p + (s[(v - 20) % 10] || s[v] || s[0]); };

export function reads(group, line, poolRows) {
  if (!line || !poolRows || poolRows.length < 8) return [];
  const g = GROUPS[group]; const all = [...g.std, ...g.adv];
  const L = (k) => { const s = all.find((x) => x[0] === k); return { v: s ? s[2](line) : null, m: s ? median(poolRows, s) : null }; };
  const P = (k) => { const s = all.find((x) => x[0] === k); return s ? percentile(poolRows, s, s[2](line)) : null; };
  return (READS[group] || []).map((f) => { try { return f(L, P); } catch (e) { return null; } }).filter(Boolean);
}
