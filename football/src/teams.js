// Team names, conferences and team-level stats.
export const TEAMS = {
  ARI: ['Cardinals', 'Arizona', 'NFC', 'West'], ATL: ['Falcons', 'Atlanta', 'NFC', 'South'], BAL: ['Ravens', 'Baltimore', 'AFC', 'North'],
  BUF: ['Bills', 'Buffalo', 'AFC', 'East'], CAR: ['Panthers', 'Carolina', 'NFC', 'South'], CHI: ['Bears', 'Chicago', 'NFC', 'North'],
  CIN: ['Bengals', 'Cincinnati', 'AFC', 'North'], CLE: ['Browns', 'Cleveland', 'AFC', 'North'], DAL: ['Cowboys', 'Dallas', 'NFC', 'East'],
  DEN: ['Broncos', 'Denver', 'AFC', 'West'], DET: ['Lions', 'Detroit', 'NFC', 'North'], GB: ['Packers', 'Green Bay', 'NFC', 'North'],
  HOU: ['Texans', 'Houston', 'AFC', 'South'], IND: ['Colts', 'Indianapolis', 'AFC', 'South'], JAX: ['Jaguars', 'Jacksonville', 'AFC', 'South'],
  KC: ['Chiefs', 'Kansas City', 'AFC', 'West'], LV: ['Raiders', 'Las Vegas', 'AFC', 'West'], OAK: ['Raiders', 'Oakland', 'AFC', 'West'],
  LAC: ['Chargers', 'Los Angeles', 'AFC', 'West'], SD: ['Chargers', 'San Diego', 'AFC', 'West'], LA: ['Rams', 'Los Angeles', 'NFC', 'West'],
  LAR: ['Rams', 'Los Angeles', 'NFC', 'West'], STL: ['Rams', 'St. Louis', 'NFC', 'West'], MIA: ['Dolphins', 'Miami', 'AFC', 'East'],
  MIN: ['Vikings', 'Minnesota', 'NFC', 'North'], NE: ['Patriots', 'New England', 'AFC', 'East'], NO: ['Saints', 'New Orleans', 'NFC', 'South'],
  NYG: ['Giants', 'New York', 'NFC', 'East'], NYJ: ['Jets', 'New York', 'AFC', 'East'], PHI: ['Eagles', 'Philadelphia', 'NFC', 'East'],
  PIT: ['Steelers', 'Pittsburgh', 'AFC', 'North'], SF: ['49ers', 'San Francisco', 'NFC', 'West'], SEA: ['Seahawks', 'Seattle', 'NFC', 'West'],
  TB: ['Buccaneers', 'Tampa Bay', 'NFC', 'South'], TEN: ['Titans', 'Tennessee', 'AFC', 'South'], WAS: ['Commanders', 'Washington', 'NFC', 'East'],
};
export const teamName = (t, y) => {
  const e = TEAMS[t]; if (!e) return t || '';
  if (t === 'WAS' && y) return y >= 2022 ? 'Commanders' : y >= 2020 ? 'Football Team' : 'Redskins';
  return e[0];
};
export const teamFull = (t, y) => { const e = TEAMS[t]; return e ? `${e[1]} ${teamName(t, y)}` : t; };
export const conf = (t) => (TEAMS[t] ? TEAMS[t][2] : '');
export const division = (t) => (TEAMS[t] ? `${TEAMS[t][2]} ${TEAMS[t][3]}` : '');

const n = (v) => +v || 0;
const plays = (r) => n(r.attempts) + n(r.sacks_suffered) + n(r.carries);
const oplays = (r) => n(r.opp_attempts) + n(r.opp_sacks_suffered) + n(r.opp_carries);
// [key, label, fn, fmt, dir]
export const TEAM_STATS = [
  ['winpct', 'Win %', (r) => (n(r.w) + n(r.t) / 2) / (n(r.gp) || 1), 'd3', 1],
  ['diff', 'Point diff/G', (r) => (n(r.pf) - n(r.pa)) / (n(r.gp) || 1), 'd1s', 1],
  ['ppg', 'Points/G', (r) => n(r.pf) / (n(r.gp) || 1), 'd1', 1],
  ['papg', 'Allowed/G', (r) => n(r.pa) / (n(r.gp) || 1), 'd1', -1],
  ['offepa', 'Off EPA/play', (r) => (n(r.passing_epa) + n(r.rushing_epa)) / (plays(r) || 1), 'd3s', 1],
  ['pepadb', 'Pass EPA/db', (r) => n(r.passing_epa) / ((n(r.attempts) + n(r.sacks_suffered)) || 1), 'd3s', 1],
  ['repac', 'Rush EPA/carry', (r) => n(r.rushing_epa) / (n(r.carries) || 1), 'd3s', 1],
  ['defepa', 'Def EPA/play', (r) => (n(r.opp_passing_epa) + n(r.opp_rushing_epa)) / (oplays(r) || 1), 'd3s', -1],
  ['ydspg', 'Yards/G', (r) => (n(r.passing_yards) + n(r.rushing_yards)) / (n(r.gp) || 1), 'd1', 1],
  ['ydsapg', 'Yds allowed/G', (r) => (n(r.opp_passing_yards) + n(r.opp_rushing_yards)) / (n(r.gp) || 1), 'd1', -1],
  ['tomargin', 'Turnover margin', (r) => n(r.def_interceptions) + n(r.fumble_recovery_opp) - n(r.passing_interceptions) - n(r.sack_fumbles_lost) - n(r.rushing_fumbles_lost) - n(r.receiving_fumbles_lost), 'int', 1],
  ['dsacks', 'Sacks', (r) => n(r.def_sacks), 'd1', 1],
  ['skallowed', 'Sacks allowed', (r) => n(r.sacks_suffered), 'int', -1],
];
