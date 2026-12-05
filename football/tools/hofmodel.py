"""Football Hall of Fame model for Diamond Football.

Logistic regression on every drafted player since 1980 who has been retired long enough
to be eligible, using First-team All-Pro selections, Pro Bowls, Pro Football Reference's
weighted Approximate Value, MVP / Offensive / Defensive Player of the Year awards,
Super Bowl titles, and position. Labels are the Hall of Fame flags in nflverse's
draft data. Undrafted players are not covered.
"""
import re, unicodedata, numpy as np, pandas as pd
from sklearn.linear_model import LogisticRegression

GROUP = {'QB':'QB','RB':'RB','FB':'RB','WR':'WR','KR':'WR','TE':'TE','T':'OL','G':'OL','C':'OL','OL':'OL','OT':'OL','OG':'OL','LS':'OL',
         'DE':'DL','DT':'DL','NT':'DL','DL':'DL','LB':'LB','OLB':'LB','ILB':'LB','DB':'DB','CB':'DB','S':'DB','SAF':'DB','FS':'DB','K':'K','P':'P'}
GROUPS = ['QB','RB','WR','TE','OL','DL','LB','DB','K','P']
CAREER = {'QB':15,'K':15,'P':15,'OL':12,'RB':9}
MVP = "1980 Brian Sipe|1981 Ken Anderson|1982 Mark Moseley|1983 Joe Theismann|1984 Dan Marino|1985 Marcus Allen|1986 Lawrence Taylor|1987 John Elway|1988 Boomer Esiason|1989 Joe Montana|1990 Joe Montana|1991 Thurman Thomas|1992 Steve Young|1993 Emmitt Smith|1994 Steve Young|1995 Brett Favre|1996 Brett Favre|1997 Brett Favre|1997 Barry Sanders|1998 Terrell Davis|1999 Kurt Warner|2000 Marshall Faulk|2001 Kurt Warner|2002 Rich Gannon|2003 Peyton Manning|2003 Steve McNair|2004 Peyton Manning|2005 Shaun Alexander|2006 LaDainian Tomlinson|2007 Tom Brady|2008 Peyton Manning|2009 Peyton Manning|2010 Tom Brady|2011 Aaron Rodgers|2012 Adrian Peterson|2013 Peyton Manning|2014 Aaron Rodgers|2015 Cam Newton|2016 Matt Ryan|2017 Tom Brady|2018 Patrick Mahomes|2019 Lamar Jackson|2020 Aaron Rodgers|2021 Aaron Rodgers|2022 Patrick Mahomes|2023 Lamar Jackson|2024 Josh Allen|2025 Matthew Stafford"
OPOY = "1980 Earl Campbell|1981 Ken Anderson|1982 Dan Fouts|1983 Joe Theismann|1984 Dan Marino|1985 Marcus Allen|1986 Eric Dickerson|1987 Jerry Rice|1988 Roger Craig|1989 Joe Montana|1990 Warren Moon|1991 Thurman Thomas|1992 Steve Young|1993 Jerry Rice|1994 Barry Sanders|1995 Brett Favre|1996 Terrell Davis|1997 Barry Sanders|1998 Terrell Davis|1999 Marshall Faulk|2000 Marshall Faulk|2001 Marshall Faulk|2002 Priest Holmes|2003 Jamal Lewis|2004 Peyton Manning|2005 Shaun Alexander|2006 LaDainian Tomlinson|2007 Tom Brady|2008 Drew Brees|2009 Chris Johnson|2010 Tom Brady|2011 Drew Brees|2012 Adrian Peterson|2013 Peyton Manning|2014 DeMarco Murray|2015 Cam Newton|2016 Matt Ryan|2017 Todd Gurley|2018 Patrick Mahomes|2019 Michael Thomas|2020 Derrick Henry|2021 Cooper Kupp|2022 Justin Jefferson|2023 Christian McCaffrey|2024 Saquon Barkley|2025 Jaxon Smith-Njigba"
DPOY = "1980 Lester Hayes|1981 Lawrence Taylor|1982 Lawrence Taylor|1983 Doug Betters|1984 Kenny Easley|1985 Mike Singletary|1986 Lawrence Taylor|1987 Reggie White|1988 Mike Singletary|1989 Keith Millard|1990 Bruce Smith|1991 Pat Swilling|1992 Cortez Kennedy|1993 Rod Woodson|1994 Deion Sanders|1995 Bryce Paup|1996 Bruce Smith|1997 Dana Stubblefield|1998 Reggie White|1999 Warren Sapp|2000 Ray Lewis|2001 Michael Strahan|2002 Derrick Brooks|2003 Ray Lewis|2004 Ed Reed|2005 Brian Urlacher|2006 Jason Taylor|2007 Bob Sanders|2008 James Harrison|2009 Charles Woodson|2010 Troy Polamalu|2011 Terrell Suggs|2012 J.J. Watt|2013 Luke Kuechly|2014 J.J. Watt|2015 J.J. Watt|2016 Khalil Mack|2017 Aaron Donald|2018 Aaron Donald|2019 Stephon Gilmore|2020 Aaron Donald|2021 T.J. Watt|2022 Nick Bosa|2023 Myles Garrett|2024 Patrick Surtain II|2025 Myles Garrett"
SB_EARLY = {1980:'RAI',1981:'SF',1982:'WAS',1983:'RAI',1984:'SF',1985:'CHI',1986:'NYG',1987:'WAS',1988:'SF',1989:'SF',1990:'NYG',1991:'WAS',1992:'DAL',
            1993:'DAL',1994:'SF',1995:'DAL',1996:'GB',1997:'DEN',1998:'DEN'}
ALIAS = {'LV':'RAI','OAK':'RAI','LAR':'RAM','STL':'RAM','LA':'RAM','ARI':'PHO','ARZ':'PHO','LAC':'SD','SL':'RAM','HST':'HOU','BLT':'BAL','CLV':'CLE'}
BANDS = [(.6,'Likely'),(.3,'Borderline'),(.1,'Long shot'),(0,'Unlikely')]
META = {}

def norm(s):
    s = unicodedata.normalize('NFKD', str(s)).encode('ascii','ignore').decode().lower()
    s = re.sub(r'\b(jr|sr|ii|iii|iv)\b', '', s); return re.sub(r'[^a-z]', '', s)

def awards():
    rows = []
    for kind, txt in (('mvp',MVP),('opoy',OPOY),('dpoy',DPOY)):
        for it in txt.split('|'):
            y, n = it.split(' ', 1); rows.append((kind, int(y), norm(n)))
    return pd.DataFrame(rows, columns=['kind','season','key'])

def base(cache, get, cur):
    d = pd.read_csv(get('draft_picks/draft_picks.csv', True), low_memory=False)
    d['group'] = d.position.map(GROUP).fillna('DB')
    for c in ['allpro','probowls','w_av','games']: d[c] = pd.to_numeric(d[c], errors='coerce').fillna(0)
    d['to'] = pd.to_numeric(d['to'], errors='coerce')
    d['key'] = d.pfr_player_name.map(norm)
    aw = awards()
    for kind in ('mvp','opoy','dpoy'):
        a = aw[aw.kind == kind]
        d[kind] = [int(((a.key == k) & (a.season >= s) & (a.season <= (t if t == t else 2100))).sum()) for k, s, t in zip(d.key, d.season, d.to)]
    g = pd.read_csv(get('schedules/games.csv'), low_memory=False); g = g[(g.game_type == 'SB') & g.home_score.notna()]
    win = dict(SB_EARLY)
    for r in g.itertuples(): win[int(r.season)] = r.home_team if r.home_score > r.away_score else r.away_team
    win = {y: ALIAS.get(t, t) for y, t in win.items()}
    sb = {}
    for y in sorted(win):
        f = get(f'rosters/roster_{y}.csv')
        if not f: continue
        r = pd.read_csv(f, usecols=['team','gsis_id'], low_memory=False)
        for pid in r[r.team.map(lambda t: ALIAS.get(t, t)) == win[y]].gsis_id.dropna().unique(): sb[pid] = sb.get(pid, 0) + 1
    d['sb'] = d.gsis_id.map(sb).fillna(0).astype(int)
    d['major'] = d.mvp * 2 + d.opoy + d.dpoy * 1.5
    d['seasons'] = (d['to'].fillna(d.season) - d.season + 1).clip(lower=1)
    d['hof'] = d.hof.astype(str).str.lower().isin(['true','1','yes'])
    return d

def X(d):
    x = pd.DataFrame({'allpro': d.allpro, 'probowls': d.probowls, 'wav10': d.w_av / 10, 'major': d.major, 'sb': d.sb})
    for g in GROUPS[1:]: x['g_' + g] = (d.group == g).astype(float)
    return x

def band(p):
    for cut, lab in BANDS:
        if p >= cut: return lab

def player_table(cache, get, cur):
    d = base(cache, get, cur)
    elig = d[(d.to <= cur - 6) & (d.games >= 16)]
    m = LogisticRegression(C=1.0, max_iter=5000).fit(X(elig), elig.hof)
    coef = dict(zip(X(elig).columns, m.coef_[0])); b0 = float(m.intercept_[0])
    d['p'] = m.predict_proba(X(d))[:, 1]
    # outcome rates per band among players retired long enough to have had several votes
    old = d[(d.to <= cur - 11) & (d.games >= 16)]
    rates = {}
    for _, lab in BANDS:
        s = old[old.p.map(band) == lab]; rates[lab] = [int(len(s)), int(s.hof.sum())]
    # out-of-time check: tune on retired <= cur-14, test on cur-13..cur-6
    tr = elig[elig.to <= cur - 14]; te = elig[elig.to > cur - 14]
    mt = LogisticRegression(C=1.0, max_iter=5000).fit(X(tr), tr.hof); pt = mt.predict_proba(X(te))[:, 1]
    test = {lab: [int(sum(1 for p in pt if band(p) == lab)), int(sum(1 for p, h in zip(pt, te.hof) if band(p) == lab and h))] for _, lab in BANDS}
    hof_te = int(te.hof.sum()); caught = int(sum(1 for p, h in zip(pt, te.hof) if h and p >= .3))
    META.update({'coef': {k: round(float(v), 4) for k, v in coef.items()}, 'b0': round(b0, 4), 'rates': rates, 'test': test,
                 'test_span': [int(cur - 13), int(cur - 6)], 'test_hof': hof_te, 'test_caught': caught, 'n_train': int(len(elig)), 'n_hof': int(elig.hof.sum())})
    # comparables: retired, eligible, same group
    F = ['allpro','probowls','w_av','major','sb']; sd = elig[F].std().replace(0, 1)
    pool = {g: elig[elig.group == g] for g in GROUPS}
    out = {}
    for r in d[d.gsis_id.notna()].itertuples():
        active = (r.to == r.to) and r.to >= cur - 1
        p = float(r.p); show = False; mode = 'in' if r.hof else ('active' if active else 'retired')
        pp = None
        if r.hof: show = True
        elif not active: show = p >= .05 and r.games >= 16
        else:
            if p >= .05: show = True
            elif r.seasons <= 6 and (r.allpro >= 1 or r.probowls >= .5 * r.seasons or r.major > 0):
                L = CAREER.get(r.group, 10); k = max(0, L - r.seasons) / r.seasons
                proj = pd.DataFrame([{'allpro': r.allpro * (1 + k), 'probowls': r.probowls * (1 + k), 'w_av': r.w_av * (1 + k), 'major': r.major,
                                      'sb': r.sb, 'group': r.group}])
                pp = float(m.predict_proba(X(proj))[:, 1][0]); show = True; mode = 'early'
        if not show: continue
        pg = pool.get(r.group)
        comps = []
        if pg is not None and len(pg):
            v = np.array([r.allpro, r.probowls, r.w_av, r.major, r.sb], float)
            dist = (((pg[F] - v) / sd) ** 2).sum(axis=1) ** .5
            near = pg.assign(_d=dist)
            near = near[near.gsis_id != r.gsis_id].nsmallest(4, '_d')
            comps = [[c.pfr_player_name, int(bool(c.hof)), int(c.allpro), int(c.probowls), int(c.w_av), int(c.to)] for c in near.itertuples()]
        contrib = {k: round(float(coef[k] * val), 3) for k, val in (('allpro', r.allpro), ('probowls', r.probowls), ('wav10', r.w_av / 10), ('major', r.major), ('sb', r.sb))}
        contrib['pos'] = round(float(coef.get('g_' + r.group, 0.0)), 3)
        e = {'show': 1, 'm': mode, 'p': round(p, 4), 'g': r.group, 'ap': int(r.allpro), 'pb': int(r.probowls), 'av': int(r.w_av), 'mvp': int(r.mvp),
             'opoy': int(r.opoy), 'dpoy': int(r.dpoy), 'sb': int(r.sb), 'yrs': int(r.seasons), 'to': int(r.to) if r.to == r.to else None,
             'comps': comps, 'c': contrib}
        if pp is not None: e['pp'] = round(pp, 4)
        out[r.gsis_id] = e
    return out
