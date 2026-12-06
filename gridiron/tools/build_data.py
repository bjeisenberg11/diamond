#!/usr/bin/env python3
"""Build the data files for Gridiron from nflverse open data.

Run from the repo root:  python3 gridiron/tools/build_data.py
Downloads into gridiron/tools/.cache/ (git-ignored) and writes gridiron/data/.
Re-running refreshes everything; it is safe to run weekly during the season.
"""
import os, sys, json, re, math, unicodedata, subprocess, datetime, hashlib, warnings
import numpy as np, pandas as pd
warnings.filterwarnings('ignore')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'tools', '.cache'); OUT = os.path.join(ROOT, 'data')
REL = 'https://github.com/nflverse/nflverse-data/releases/download/'
FIRST = 1999
os.makedirs(CACHE, exist_ok=True)
for sub in ('s', 'c', 't'): os.makedirs(os.path.join(OUT, sub), exist_ok=True)

def get(path, fresh=False):
    f = os.path.join(CACHE, path.replace('/', '__'))
    if fresh or not os.path.exists(f) or os.path.getsize(f) < 100:
        r = subprocess.run(['curl', '-sfL', '--retry', '3', '-o', f, '--max-time', '180', REL + path])
        if r.returncode != 0: return None
    return f

def csv(path, fresh=False, **kw):
    f = get(path, fresh)
    return pd.read_csv(f, low_memory=False, **kw) if f else None

# ---------------------------------------------------------------- seasons ----
now = datetime.date.today()
CUR = now.year if now.month >= 9 else now.year - 1
games = csv('schedules/games.csv', fresh=True)
games = games[games.game_type == 'REG']
played = games.dropna(subset=['home_score'])
if not len(played[played.season == CUR]): CUR -= 1
SEASONS = list(range(FIRST, CUR + 1))
print('seasons', SEASONS[0], '-', SEASONS[-1])

# ------------------------------------------------------- player seasons ------
KEEP = ['games','completions','attempts','passing_yards','passing_tds','passing_interceptions','sacks_suffered','sack_yards_lost','sack_fumbles_lost',
        'passing_air_yards','passing_yards_after_catch','passing_first_downs','passing_epa','passing_cpoe','passing_20','passing_40',
        'carries','rushing_yards','rushing_tds','rushing_fumbles_lost','rushing_first_downs','rushing_epa','rushing_10','rushing_20',
        'receptions','targets','receiving_yards','receiving_tds','receiving_fumbles_lost','receiving_air_yards','receiving_yards_after_catch',
        'receiving_first_downs','receiving_epa','receiving_20','receiving_40','target_share','air_yards_share','wopr',
        'def_tackles_solo','def_tackle_assists','def_tackles_with_assist','def_tackles_for_loss','def_sacks','def_qb_hits','def_interceptions',
        'def_interception_yards','def_pass_defended','def_fumbles_forced','fumble_recovery_opp','def_tds','def_safeties',
        'fg_made','fg_att','fg_long','fg_made_50_59','fg_made_60_','fg_missed_50_59','fg_missed_60_','fg_made_40_49','fg_missed_40_49','pat_made','pat_att','gwfg_made',
        'pt_att','pt_yards','pt_net_yards','pt_inside_20','pt_touchback',
        'punt_returns','punt_return_yards','kickoff_returns','kickoff_return_yards','special_teams_tds','fantasy_points_ppr',
        'qb_db','qb_aepa','qb_aw']  # last three: adjusted EPA from play-by-play (qbpbp.py)
QBC = ['qb_db', 'qb_aepa', 'qb_aw']
COLS = ['id','season','team','pos'] + KEEP

def tidy(v):
    if v is None or (isinstance(v, float) and (math.isnan(v) or math.isinf(v))): return None
    if isinstance(v, (np.integer,)): return int(v)
    if isinstance(v, (float, np.floating)):
        v = float(v); return int(v) if v.is_integer() else round(v, 4)
    return v

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qbpbp
PBP = qbpbp.weekly(ROOT, get, SEASONS, CUR)
PBP_SEASON = PBP.groupby(['id', 'season'])[QBC].sum().reset_index()
def with_pbp(d, keys):
    d = d.drop(columns=[c for c in QBC if c in d])
    src = PBP_SEASON if keys == ['id', 'season'] else PBP
    return d.merge(src[keys + QBC], on=keys, how='left')

frames = []
for y in SEASONS:
    d = csv(f'stats_player/stats_player_reg_{y}.csv', fresh=(y >= CUR - 1))
    if d is None: print('missing season', y); continue
    d = d[d.season_type == 'REG'] if 'season_type' in d else d
    d = d.rename(columns={'player_id': 'id', 'recent_team': 'team', 'position': 'pos'})
    d = with_pbp(d.assign(season=y), ['id', 'season'])
    for c in KEEP:
        if c not in d: d[c] = np.nan
    frames.append(d)
allp = pd.concat(frames, ignore_index=True)
allp = allp[allp.id.notna()]
allp['games'] = pd.to_numeric(allp.games, errors='coerce').fillna(0).clip(upper=17)

def table(df):
    return {'cols': COLS, 'rows': [[tidy(v) for v in r] for r in df[COLS].itertuples(index=False)]}

for y in SEASONS:
    df = allp[allp.season == y]
    json.dump(table(df), open(os.path.join(OUT, 's', f'{y}.json'), 'w'), separators=(',', ':'))

def shard(pid): return int(re.sub(r'\D', '', str(pid))[-2:] or 0) % 64
allp['shard'] = allp.id.map(shard)
done = allp[allp.season < CUR]  # current season lives in s/{CUR}.json so weekly refreshes stay small
for s, g in done.groupby('shard'):
    out = {}
    for pid, gg in g.sort_values('season').groupby('id'): out[pid] = [[tidy(v) for v in r] for r in gg[COLS].itertuples(index=False)]
    json.dump({'cols': COLS, 'players': out}, open(os.path.join(OUT, 'c', f'{s}.json'), 'w'), separators=(',', ':'))

# ----------------------------------------------------------- last 4 weeks ----
wk = csv(f'stats_player/stats_player_week_{CUR}.csv', fresh=True)
WEEK = 0
if wk is not None:
    wk = wk[wk.season_type == 'REG'].rename(columns={'player_id': 'id', 'recent_team': 'team', 'position': 'pos'})
    wk = with_pbp(wk.assign(season=CUR), ['id', 'season', 'week'])
    WEEK = int(wk.week.max()); lo = WEEK - 3
    w = wk[wk.week >= lo].copy(); w['games'] = 1
    for c in KEEP:
        if c not in w: w[c] = np.nan
    summ = [c for c in KEEP if c not in ('target_share', 'air_yards_share', 'wopr', 'passing_cpoe', 'fg_long')]
    agg = w.groupby('id')[summ].sum(min_count=1)
    agg['fg_long'] = w.groupby('id').fg_long.max()
    att = w.assign(_a=w.attempts.fillna(0), _c=w.passing_cpoe * w.attempts.fillna(0))
    agg['passing_cpoe'] = att.groupby('id')._c.sum() / att.groupby('id')._a.sum().replace(0, np.nan)
    for c in ('target_share', 'air_yards_share', 'wopr'): agg[c] = w.groupby('id')[c].mean()
    last = w.sort_values('week').groupby('id').last()
    agg['team'] = last.team; agg['pos'] = last.pos; agg['season'] = CUR
    agg = agg.reset_index()
    json.dump(dict(table(agg), weeks=[lo, WEEK]), open(os.path.join(OUT, 'l4.json'), 'w'), separators=(',', ':'))

# ------------------------------------------------------------- game logs ----
# One row per player per game, stored sparsely (only non-zero stats). Completed seasons go in
# g/{shard}.json; the current season goes in w/{CUR}.json so weekly refreshes stay small.
os.makedirs(os.path.join(OUT, 'g'), exist_ok=True); os.makedirs(os.path.join(OUT, 'w'), exist_ok=True)
GK = [c for c in KEEP if c != 'games']
def sparse(r):
    out = []
    for i, c in enumerate(GK):
        v = tidy(getattr(r, c))
        if v not in (None, 0): out += [i, v]
    return out
logs = {}
for y in SEASONS:
    wf = csv(f'stats_player/stats_player_week_{y}.csv', fresh=(y >= CUR - 1))
    if wf is None: continue
    wf = wf[wf.season_type == 'REG'].rename(columns={'player_id': 'id', 'recent_team': 'team'})
    wf = with_pbp(wf.assign(season=y), ['id', 'season', 'week'])
    for c in GK:
        if c not in wf: wf[c] = np.nan
    wf = wf.sort_values(['id', 'week'])
    rows = {pid: [[int(y), int(r.week), sparse(r)] for r in g.itertuples(index=False)] for pid, g in wf.groupby('id')}
    if y == CUR:
        json.dump({'cols': GK, 'players': rows}, open(os.path.join(OUT, 'w', f'{y}.json'), 'w'), separators=(',', ':'))
    else:
        for pid, rr in rows.items(): logs.setdefault(pid, []).extend(rr)
byshard = {}
for pid, rr in logs.items(): byshard.setdefault(shard(pid), {})[pid] = rr
for sh in range(64):
    json.dump({'cols': GK, 'players': byshard.get(sh, {})}, open(os.path.join(OUT, 'g', f'{sh}.json'), 'w'), separators=(',', ':'))

# ------------------------------------------------------------------ teams ----
TK = ['completions','attempts','passing_yards','passing_tds','passing_interceptions','sacks_suffered','passing_epa','carries','rushing_yards','rushing_tds',
      'rushing_epa','receiving_yards','passing_first_downs','rushing_first_downs','sack_fumbles_lost','rushing_fumbles_lost','receiving_fumbles_lost',
      'def_sacks','def_interceptions','fumble_recovery_opp','def_tds','penalty_yards']
for y in SEASONS:
    tw = csv(f'stats_team/stats_team_week_{y}.csv', fresh=(y >= CUR - 1))
    if tw is None: continue
    tw = tw[tw.season_type == 'REG']
    for c in TK:
        if c not in tw: tw[c] = 0
    off = tw.groupby('team')[TK].sum()
    opp = tw.groupby('opponent_team')[['passing_yards','rushing_yards','passing_epa','rushing_epa','attempts','carries','sacks_suffered','passing_tds','rushing_tds']].sum()
    opp.columns = ['opp_' + c for c in opp.columns]
    g = played[played.season == y]
    rec = {}
    for r in g.itertuples():
        for t, pf, pa in ((r.home_team, r.home_score, r.away_score), (r.away_team, r.away_score, r.home_score)):
            e = rec.setdefault(t, [0, 0, 0, 0, 0, 0]); e[0] += pf > pa; e[1] += pf < pa; e[2] += pf == pa; e[3] += pf; e[4] += pa; e[5] += 1
    rows = []
    for t in off.index:
        if t not in rec: continue
        o = off.loc[t]; p = opp.loc[t] if t in opp.index else None; w_, l_, tie, pf, pa, gp = rec[t]
        row = {'team': t, 'w': w_, 'l': l_, 't': tie, 'gp': gp, 'pf': int(pf), 'pa': int(pa)}
        row.update({k: tidy(o[k]) for k in TK})
        if p is not None: row.update({k: tidy(p[k]) for k in p.index})
        rows.append(row)
    json.dump(rows, open(os.path.join(OUT, 't', f'{y}.json'), 'w'), separators=(',', ':'))

# ---------------------------------------------------------------- players ----
pl = csv('players/players.csv', fresh=True)
pl = pl.set_index('gsis_id')
first = allp.groupby('id').season.min(); last = allp.groupby('id').season.max()
lastrow = allp.sort_values('season').groupby('id').last()

import hofmodel as H
hof = H.player_table(CACHE, get, CUR)

index = []
for pid in first.index:
    info = pl.loc[pid] if pid in pl.index else None
    lr = lastrow.loc[pid]
    name = (info.display_name if info is not None and isinstance(info.display_name, str) else lr.player_display_name)
    rookie = int(info.rookie_season) if info is not None and info.rookie_season == info.rookie_season else int(first[pid])
    head = (info.headshot if info is not None and isinstance(info.headshot, str) else (lr.headshot_url if isinstance(lr.headshot_url, str) else None))
    pos = (info.position if info is not None and isinstance(info.position, str) else lr.pos)
    active = int(last[pid]) >= CUR - 1 and not (info is not None and info.status in ('RET',))
    if not isinstance(name, str): name = str(lr.player_name) if isinstance(lr.player_name, str) else pid
    pos = pos if isinstance(pos, str) else ''
    e = {'id': pid, 'n': name, 'p': pos, 't': lr.team if isinstance(lr.team, str) else '', 'f': int(first[pid]), 'l': int(last[pid]), 'r': rookie, 'a': int(active)}
    if head: e['h'] = head
    if info is not None:
        if info.draft_year == info.draft_year and info.draft_round == info.draft_round:
            e['d'] = [int(info.draft_year), int(info.draft_round), int(info.draft_pick) if info.draft_pick == info.draft_pick else None, info.draft_team if isinstance(info.draft_team, str) else None]
        if isinstance(info.college_name, str): e['col'] = info.college_name
        if isinstance(info.birth_date, str): e['b'] = info.birth_date
    if pid in hof: e['hof'] = hof[pid]
    index.append(e)
index.sort(key=lambda e: (-e['l'], e['n']))
# slim search index; details go with the career shard; hall of fame cards in their own file
json.dump([[e['id'], e['n'], e['p'], e['t'], e['f'], e['l'], e['a']] for e in index], open(os.path.join(OUT, 'players.json'), 'w'), separators=(',', ':'))
json.dump({e['id']: e['hof'] for e in index if 'hof' in e}, open(os.path.join(OUT, 'hof.json'), 'w'), separators=(',', ':'))
info = {}
for e in index: info.setdefault(shard(e['id']), {})[e['id']] = {k: e[k] for k in ('h', 'd', 'col', 'b', 'r') if k in e}
for sh, m in info.items():
    f = os.path.join(OUT, 'c', f'{sh}.json'); j = json.load(open(f)); j['info'] = m
    json.dump(j, open(f, 'w'), separators=(',', ':'))
# seasons where the source data lacks a stat (counted as zero there), so the app shows a dash instead
gaps = {'targets': [], 'air': [], 'cpoe': []}
for y in SEASONS:
    d = allp[allp.season == y]; rec = pd.to_numeric(d.receptions, errors='coerce').fillna(0).sum()
    if pd.to_numeric(d.targets, errors='coerce').fillna(0).sum() < 0.5 * rec: gaps['targets'].append(int(y))
    if pd.to_numeric(d.receiving_air_yards, errors='coerce').fillna(0).sum() < 3 * rec: gaps['air'].append(int(y))
    if pd.to_numeric(d.passing_cpoe, errors='coerce').notna().sum() < 40: gaps['cpoe'].append(int(y))
print('data gaps', {k: (v[0], v[-1]) if v else None for k, v in gaps.items()})
meta = {'built': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'season': CUR, 'week': WEEK, 'first': FIRST, 'gaps': gaps,
        'hof': H.META, 'qbs': qbpbp.fit(allp)}
meta['v'] = hashlib.sha1(json.dumps(meta, sort_keys=True).encode()).hexdigest()[:8]
json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'), separators=(',', ':'))
print('players', len(index), 'season', CUR, 'week', WEEK, 'hof cards', sum(1 for e in index if e.get('hof', {}).get('show')))
