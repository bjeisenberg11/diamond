"""Quarterback adjusted EPA from nflverse play-by-play, used by build_data.py.

For every quarterback dropback (passes, sacks and scrambles; two-point tries left out):
  * opponent adjustment: subtract how much better or worse than league average the
    defense was at allowing EPA per dropback that season (shrunk toward average for
    small samples), so a game against a great pass defense isn't held against him;
  * era: the result is measured against that season's league average, so 0 is average in
    any year and seasons from different eras can be compared and combined;
  * garbage time: plays where the offense's win probability is below 10% or above 90%
    count a quarter as much as other plays.

Output per quarterback per week: qb_db (dropbacks), qb_aepa (weighted, adjusted EPA total)
and qb_aw (total weight). Adjusted EPA per dropback = qb_aepa / qb_aw. These sum cleanly,
so the app can combine weeks and seasons the same way it combines every other stat.

Completed seasons are saved to tools/pbp/{season}.csv and reused; the current and previous
season are rebuilt each run.
"""
import os
import pandas as pd

USE = ['season', 'week', 'season_type', 'posteam', 'defteam', 'qb_dropback', 'qb_epa', 'wp', 'passer_id', 'two_point_attempt']
GARBAGE_WEIGHT = 0.25
WP_LO, WP_HI = 0.10, 0.90
SHRINK = 150  # dropbacks of league-average defense mixed into each defense's rate


def season(get, y):
    f = get(f'pbp/play_by_play_{y}.csv.gz', fresh=False)
    if not f: return None
    d = pd.read_csv(f, low_memory=False, usecols=lambda c: c in USE, compression='gzip')
    d = d[(d.season_type == 'REG') & (d.qb_dropback == 1) & (d.two_point_attempt.fillna(0) != 1)]
    d = d.dropna(subset=['qb_epa', 'passer_id', 'defteam'])
    wp = pd.to_numeric(d.wp, errors='coerce')
    d = d.assign(w=1.0)
    d.loc[(wp < WP_LO) | (wp > WP_HI), 'w'] = GARBAGE_WEIGHT
    # defense quality: weighted EPA per dropback allowed, shrunk toward the league rate
    lg = (d.qb_epa * d.w).sum() / d.w.sum()
    dd = d.assign(we=d.qb_epa * d.w).groupby('defteam')[['we', 'w']].sum()
    dd['rate'] = (dd.we + SHRINK * lg) / (dd.w + SHRINK)
    # adjusted for the defense, then measured against that season's league average so eras compare
    d['adj'] = d.qb_epa - d.defteam.map(dd.rate - lg).fillna(0) - lg
    d['aepa'] = d.adj * d.w
    out = d.groupby(['passer_id', 'season', 'week']).agg(qb_db=('qb_epa', 'size'), qb_aepa=('aepa', 'sum'), qb_aw=('w', 'sum')).reset_index()
    out = out.rename(columns={'passer_id': 'id'})
    out['qb_aepa'] = out.qb_aepa.round(3); out['qb_aw'] = out.qb_aw.round(2)
    return out


def weekly(root, get, seasons, cur):
    """One DataFrame of [id, season, week, qb_db, qb_aepa, qb_aw] for every season."""
    keep = os.path.join(root, 'tools', 'pbp'); os.makedirs(keep, exist_ok=True)
    frames = []
    for y in seasons:
        f = os.path.join(keep, f'{y}.csv')
        if y < cur - 1 and os.path.exists(f):
            frames.append(pd.read_csv(f)); continue
        d = season(get, y)
        if d is None: print('no play-by-play for', y); continue
        if y < cur: d.to_csv(f, index=False)  # the current season isn't saved; it changes weekly
        frames.append(d)
    return pd.concat(frames, ignore_index=True) if frames else pd.DataFrame(columns=['id', 'season', 'week', 'qb_db', 'qb_aepa', 'qb_aw'])


QUAL = 250  # dropbacks for a season to be used in the fit


def fit(allp):
    """Fit QB Score weights: how much this season's adjusted EPA per dropback and CPOE predict
    next season's adjusted EPA per dropback. Refit on every data build.

    Returns the weights and the scale (average qualifying season = 75, one standard deviation =
    8 points) for two versions: with CPOE (2006 on) and EPA only (for spans before 2006, when
    the source has no CPOE). The app applies the same formula to any span of games."""
    import numpy as np
    d = allp[['id', 'season', 'qb_db', 'qb_aepa', 'qb_aw', 'passing_cpoe']].copy()
    for c in ('qb_db', 'qb_aepa', 'qb_aw', 'passing_cpoe'): d[c] = pd.to_numeric(d[c], errors='coerce')
    # seasons where the source has no CPOE (before 2006) carry it as zero or blank: treat as missing
    has = d.groupby('season').passing_cpoe.apply(lambda x: (x.fillna(0) != 0).sum() >= 40)
    d.loc[~d.season.map(has), 'passing_cpoe'] = np.nan
    d = d[d.qb_db >= QUAL].copy()
    d['epa'] = d.qb_aepa / d.qb_aw
    last = int(d.season.max())
    nxt = d[['id', 'season', 'epa']].assign(season=d.season - 1).rename(columns={'epa': 'y'})
    pairs = d.merge(nxt, on=['id', 'season'])
    pairs = pairs[pairs.season + 1 < last]  # the current season is partial; don't use it as a target
    out = {'qual': QUAL, 'scale': [75, 8]}
    for name, cols in (('full', ['epa', 'passing_cpoe']), ('epa', ['epa'])):
        pp = pairs.dropna(subset=cols + ['y'])
        X = np.column_stack([pp[c] for c in cols] + [np.ones(len(pp))])
        b, *_ = np.linalg.lstsq(X, pp.y.values, rcond=None)
        pred = X @ b
        r = float(np.corrcoef(pred, pp.y)[0, 1])
        base = float(np.corrcoef(pp.epa, pp.y)[0, 1])
        allc = d.dropna(subset=cols)
        comp = sum(b[i] * allc[c] for i, c in enumerate(cols))
        out[name] = {'w': [round(float(x), 6) for x in b[:len(cols)]], 'mean': round(float(comp.mean()), 6), 'sd': round(float(comp.std()), 6),
                     'n': int(len(pp)), 'r': round(r, 3), 'r_epa': round(base, 3)}
    print('qb score fit', out)
    return out
