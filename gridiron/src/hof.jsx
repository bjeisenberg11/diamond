// Football Hall of Fame card with a written case.
import React, { useState } from 'react';

const GROUP_WORD = { QB: ['quarterback', 'quarterbacks'], RB: ['running back', 'running backs'], WR: ['wide receiver', 'wide receivers'], TE: ['tight end', 'tight ends'],
  OL: ['offensive lineman', 'offensive linemen'], DL: ['defensive lineman', 'defensive linemen'], LB: ['linebacker', 'linebackers'], DB: ['defensive back', 'defensive backs'],
  K: ['kicker', 'kickers'], P: ['punter', 'punters'] };
const CAREER = { QB: 15, K: 15, P: 15, OL: 12, RB: 9 };
const pct = (p) => (p >= 0.995 ? '99%+' : p < 0.005 ? 'under 1%' : `${Math.round(p * 100)}%`);
const band = (p) => (p >= 0.6 ? 'Likely' : p >= 0.3 ? 'Borderline' : p >= 0.1 ? 'Long shot' : 'Unlikely');
const sig = (x) => 1 / (1 + Math.exp(-x));
const logit = (p) => Math.log(Math.max(1e-6, p) / Math.max(1e-6, 1 - p));
const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const last = (n) => String(n || '').split(/\s+/).slice(-1)[0];

export function hofVerdict(h) { return h.m === 'in' ? 'Hall of Famer' : h.m === 'early' ? 'Too early' : band(h.p); }

export function hofStory(h, M, name, season) {
  const gw = GROUP_WORD[h.g] || ['player', 'players']; const nm = last(name); const out = [];
  const v = hofVerdict(h);
  const classYear = season + 1; // the next vote happens early in the following calendar year
  // 1. lead
  if (h.m === 'in') out.push(`${name} is in the Pro Football Hall of Fame. On these numbers the model gives him a ${pct(h.p)} chance${h.p >= 0.6 ? ', one of its clearer calls' : h.p >= 0.3 ? ', a case the numbers alone leave open' : ', so voters saw more in him than the numbers do'}.`);
  else if (h.m === 'early') out.push(`It's too early to call after ${plural(h.yrs, 'season', 'seasons')}, but ${name} is on a Hall of Fame track. If he kept his current pace through a typical ${CAREER[h.g] || 10}-season career for a ${gw[0]}, he'd project to about a ${pct(h.pp)} chance.`);
  else if (h.m === 'active') out.push(`If he retired today, ${name} would have a ${pct(h.p)} chance of election: ${v === 'Likely' ? 'a likely Hall of Famer' : v === 'Borderline' ? 'a borderline case' : v === 'Long shot' ? 'a long shot' : 'short of a real case'} on the numbers.`);
  else out.push(`${name} has a ${pct(h.p)} chance of election on the numbers: ${v === 'Likely' ? 'a likely Hall of Famer' : v === 'Borderline' ? 'a borderline case' : v === 'Long shot' ? 'a long shot' : 'short of a real case'}.`);
  // 2. how players in this band have fared
  const r = M.rates && M.rates[band(h.p)];
  if (r && r[0] && h.m !== 'early') out.push(`For context: of drafted players who retired at least 10 years ago and rate ${band(h.p)}, ${r[1]} of ${r[0]} are in the Hall (${Math.round((100 * r[1]) / r[0])}%).`);
  // 3. what drives it
  const c = h.c || {}; const C = M.coef || {};
  const parts = [
    ['allpro', h.ap, `${plural(h.ap, 'First-team All-Pro selection', 'First-team All-Pro selections')}`],
    ['probowls', h.pb, `${plural(h.pb, 'Pro Bowl', 'Pro Bowls')}`],
    ['wav10', h.av, `a weighted Approximate Value of ${h.av}`],
    ['major', h.mvp + h.opoy + h.dpoy, [h.mvp && plural(h.mvp, 'MVP', 'MVPs'), h.opoy && plural(h.opoy, 'Offensive Player of the Year award', 'Offensive Player of the Year awards'), h.dpoy && plural(h.dpoy, 'Defensive Player of the Year award', 'Defensive Player of the Year awards')].filter(Boolean).join(' and ')],
    ['sb', h.sb, `${plural(h.sb, 'Super Bowl title', 'Super Bowl titles')}`],
  ].filter((x) => x[1] > 0).map((x) => [...x, c[x[0]] || 0]).sort((a, b) => b[3] - a[3]);
  if (parts.length) {
    let s = `His case rests mostly on ${list(parts.slice(0, 2).map((x) => x[2]))}.`;
    if (C.allpro && C.probowls) s += ` Voters have leaned hardest on All-Pro honors: in the model, one First-team All-Pro counts about as much as ${(C.allpro / C.probowls).toFixed(1)} Pro Bowls.`;
    if (!h.ap && h.m !== 'in') s += ' Having no First-team All-Pro selection is the biggest thing holding him back.';
    out.push(s);
  }
  const posVals = Object.entries(C).filter(([k]) => k.startsWith('g_')).map(([, x]) => x).concat([0]);
  const avg = posVals.reduce((a, b) => a + b, 0) / posVals.length; const pe = (c.pos || 0) - avg;
  if (pe <= -0.35) out.push(`Position matters too: voters have been tougher on ${gw[1]}, who have needed more honors than most positions to get in.`);
  else if (pe >= 0.35) out.push(`Position helps: ${gw[1]} with this kind of résumé have been elected more readily than most positions.`);
  // 4. comparables
  if (h.comps && h.comps.length) {
    const inn = h.comps.filter((x) => x[1]).length;
    const txt = h.comps.map((x) => `${x[0]} (${x[1] ? 'in' : 'not in'}; ${plural(x[2], 'All-Pro', 'All-Pros')}, ${plural(x[3], 'Pro Bowl', 'Pro Bowls')})`);
    out.push(`The closest retired ${gw[1]} on these measures are ${list(txt)}. ${inn} of the ${h.comps.length} ${inn === 1 ? 'is' : 'are'} in the Hall.`);
  }
  // 5. what would change it / status
  if (h.m === 'active' && C.allpro && h.p < 0.95) {
    const L = logit(h.p);
    out.push(`Each season still counts. One more First-team All-Pro would move him to about ${pct(sig(L + C.allpro))}; one more Pro Bowl to about ${pct(sig(L + C.probowls))}.`);
  } else if (h.m === 'retired' && h.to) {
    const elig = h.to + 6;
    if (elig > classYear) out.push(`He becomes eligible with the class of ${elig}.`);
    else if (h.p >= 0.3) out.push(`He has been eligible since the class of ${elig}. Players with this profile often get in after several ballots, or later as a senior candidate.`);
  } else if (h.m === 'in' && h.p < 0.3) out.push(`That makes him one of the model's misses. Voters valued something these measures don't capture well, such as special-teams impact, a defining stretch, or how he changed his position.`);
  // 6. method + caveats
  const t = M.test || {};
  out.push(`How it works: the chance comes from a model trained on ${M.n_train ? M.n_train.toLocaleString() : 'every'} drafted players since 1980 who have been retired long enough to be eligible, ${M.n_hof || ''} of them Hall of Famers. As a check, a version tuned only on players who retired by ${(M.test_span || [2013])[0] - 1} rated ${M.test_caught} of the ${M.test_hof} Hall of Famers who retired from ${(M.test_span || [])[0]} to ${(M.test_span || [])[1]} Borderline or better${t.Unlikely ? `, and only ${t.Unlikely[1]} of the ${t.Unlikely[0].toLocaleString()} players it called Unlikely have been elected` : ''}.`);
  out.push(`It sees only honors, Approximate Value, awards, Super Bowl titles and position, not narrative, playoff moments or off-field factors. Super Bowl titles count any season he was on the champion's roster. Undrafted players aren't covered.`);
  return out;
}

export function HofCard({ h, meta, name, tone, onDef, season }) {
  const [open, setOpen] = useState(false);
  if (!h || !meta) return null;
  const v = hofVerdict(h); const M = meta.hof || {}; const story = hofStory(h, M, name, season);
  const tile = (k, l, val, sub, frac) => (
    <button className="hoft" key={k} onClick={() => onDef && onDef(k)}>
      <span className="hoftl">{l}</span>
      <span className="hoftv"><b>{val}</b></span>
      <span className="hofbar"><i data-ok={frac >= 1 ? 1 : 0} style={{ width: `${Math.min(100, (frac / 1.5) * 100)}%` }} /></span>
      <span className="hofts">{sub}</span>
    </button>
  );
  const chance = h.m === 'early' ? h.pp : h.p;
  const c = h.c || {};
  const factors = [['First-team All-Pro', h.ap, c.allpro], ['Pro Bowls', h.pb, c.probowls], ['Weighted AV', h.av, c.wav10], ['MVP / OPOY / DPOY', h.mvp + h.opoy + h.dpoy, c.major], ['Super Bowl titles', h.sb, c.sb]]
    .filter((f) => f[1] > 0);
  const tot = factors.reduce((a, f) => a + Math.max(0, f[2] || 0), 0) || 1;
  return (
    <section className="hof" data-tone={tone || ''}>
      <div className="hofhead"><span className="hoflab">Hall of Fame case</span><span className="hofv" data-v={v.replace(/\s/g, '').toLowerCase()}>{v}</span></div>
      <p className="hofsum">{story[0]}</p>
      <div className="hoftiles">
        {tile('hofChance', h.m === 'early' ? 'Projected' : 'Chance', pct(chance), h.m === 'active' ? 'if he retired today' : h.m === 'early' ? 'at current pace' : 'on the numbers', chance / 0.6)}
        {tile('allpro', 'All-Pro', h.ap, '1st team', h.ap / 3)}
        {tile('probowl', 'Pro Bowls', h.pb, `wAV ${h.av}`, h.pb / 7)}
      </div>
      <button className="hofmore" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide the reasoning' : 'Why — the reasoning'}</button>
      {open && (
        <div className="hofwhy">
          {story.slice(1).map((p, i) => <p key={i}>{p}</p>)}
          {factors.length > 0 && (
            <div className="hofpts">
              <h5>What drives the estimate</h5>
              {factors.map((f) => (
                <div className="hofpt" key={f[0]}><span>{f[0]} ({f[1]})</span><b>{Math.round((100 * Math.max(0, f[2] || 0)) / tot)}%</b></div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
