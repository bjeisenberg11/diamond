import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import * as D from './data.js';
import { setGaps, setQbs, GROUPS, GROUP_ORDER, aggregate, defaultGroup, groupsWithData, fmt, pool, percentile, tier, reads } from './stats.js';
import { DEFS, CATEGORIES } from './glossary.js';
import { TEAMS, TEAM_STATS, teamName, teamFull, conf, division } from './teams.js';
import { HofCard } from './hof.jsx';
import { sharePdf, shareText, grabImage, setBuild } from './pdf.js';

const BUILD = typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev';
setBuild(BUILD);
const last = (n) => String(n || '').split(/\s+/).slice(-1)[0];
const initials = (n) => String(n || '').split(/\s+/).map((w) => w[0] || '').slice(0, 2).join('');
const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} hr ago`; };

// ---------------------------------------------------------------- shared UI --
function Select({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false); const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', h); return () => document.removeEventListener('pointerdown', h);
  }, [open]);
  const cur = options.find((o) => o.v === value) || options[0];
  return (
    <div className="selwrap" ref={ref}>
      <button className="selbtn" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)} aria-label={label}>
        <span>{cur ? cur.l : ''}</span><span className="car">{'▾'}</span>
      </button>
      {open && (
        <div className="selmenu" role="listbox">
          {options.map((o) => (
            <button key={o.v} className="selopt" role="option" aria-selected={o.v === value} data-on={o.v === value ? 1 : 0} onClick={() => { onChange(o.v); setOpen(false); }}>
              {o.l}{o.s && <small>{o.s}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function Rail({ value, options, onChange }) {
  return <div className="rail" role="tablist">{options.map(([v, l]) => <button key={v} role="tab" aria-selected={value === v} data-on={value === v ? 1 : 0} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
function Loader({ cap }) { return <div className="loader"><div className="ball" aria-hidden="true"><i /><i /><i /></div><span className="cap">{cap}</span></div>; }

function Shot({ player, info, tone }) {
  const [bad, setBad] = useState(false); const src = info && info.h;
  useEffect(() => setBad(false), [src]);
  if (!player) return null;
  const cls = `shot ${tone || ''}`;
  if (!src || bad) return <div className={`${cls} mono-init`} aria-label={player.name}>{initials(player.name)}</div>;
  return <img className={cls} alt={player.name} src={src} onLoad={() => grabImage(player.id, src)} onError={() => setBad(true)} />;
}

function rich(text, open) {
  return String(text).split(/(\[\[[a-z0-9]+\]\])/).map((s, i) => {
    const m = s.match(/^\[\[([a-z0-9]+)\]\]$/);
    if (!m) return s;
    const d = DEFS[m[1]];
    return <button key={i} className="xl" onClick={() => open(m[1])}>{d ? (d.abbr || d.n) : m[1]}</button>;
  });
}
function DefSheet({ stack, setStack }) {
  const k = stack[stack.length - 1]; const d = DEFS[k];
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') setStack([]); };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [setStack]);
  if (!d) return null;
  const open = (x) => setStack([...stack, x]);
  return (
    <div className="scrim" onClick={(e) => { if (e.target === e.currentTarget) setStack([]); }}>
      <div className="sheet" role="dialog" aria-label={d.n}>
        {stack.length > 1 && <div className="crumb"><button className="back" onClick={() => setStack(stack.slice(0, -1))}>{'‹'} Back</button></div>}
        <h3>{d.n}</h3>{d.abbr && <div className="abbr">{d.abbr}</div>}
        <dl>
          <dt>What it is</dt><dd>{rich(d.w, open)}</dd>
          <dt>Why it matters</dt><dd>{rich(d.y, open)}</dd>
          <dt>How it's calculated</dt><dd className="calc">{rich(d.c, open)}</dd>
        </dl>
        <button className="close" onClick={() => setStack([])}>Done</button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ search --
function Search({ index, slot, tone, value, onPick, onClear, placeholder }) {
  const [q, setQ] = useState(''); const [focus, setFocus] = useState(false);
  const hits = useMemo(() => (index ? D.search(index, q) : []), [index, q]);
  const rec = useMemo(() => (index && focus && !q ? D.recent().map((id) => index.byId.get(id)).filter(Boolean).slice(0, 6) : []), [index, focus, q]);
  const pick = (p) => { setQ(''); setFocus(false); onPick(p); };
  const list = q ? hits : rec;
  return (
    <div className="searchwrap">
      <label className="slot">{slot}</label>
      {value ? (
        <button className="field picked" onClick={onClear}><span>{value.name}</span><span className="clr">clear {'×'}</span></button>
      ) : (
        <input className={`field ${tone || ''}`} type="search" value={q} placeholder={placeholder} autoComplete="off" autoCorrect="off" spellCheck="false"
          onChange={(e) => setQ(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)} />
      )}
      {!value && focus && list.length > 0 && (
        <div className="drop">
          {!q && <div className="drophead">Recently viewed</div>}
          {list.map((p) => (
            <button key={p.id} className="opt" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)}>
              <span>{p.name}</span><span className="meta">{[p.pos, p.team, p.active ? 'active' : `${p.first}–${String(p.last).slice(2)}`].filter(Boolean).join(' · ')}</span>
            </button>
          ))}
        </div>
      )}
      {!value && q.length >= 2 && hits.length === 0 && <div className="drop"><div className="drophead">No players since 1999 match</div></div>}
    </div>
  );
}

// ------------------------------------------------------------ player data --
function usePlayer(p, season) {
  const [s, set] = useState({ loading: false });
  useEffect(() => {
    if (!p) { set({ loading: false }); return; }
    let live = true; set({ loading: true });
    D.loadCareer(p.id, season).then((c) => live && set({ loading: false, ...c }), (e) => live && set({ loading: false, err: String(e.message || e) }));
    return () => { live = false; };
  }, [p && p.id, season]);
  return s;
}
function lineFor(data, time, l4) {
  if (!data || !data.rows) return null;
  if (time === 'career') return aggregate(data.rows);
  if (time === 'l4') { const o = l4 && l4.__o; return o ? o.find((r) => r.id === data.rows[0]?.id) || null : null; }
  const rows = data.rows.filter((r) => String(r.season) === String(time));
  return rows.length ? aggregate(rows) : null;
}

function PlayerPane({ index, meta, hof, openDef, p1, p2, setP1, setP2 }) {
  const cur = meta ? meta.season : null;
  const A = usePlayer(p1, cur); const B = usePlayer(p2, cur);
  const [time, setTime] = useState(null); const [group, setGroup] = useState(null);
  const [mode, setMode] = useState('std'); const [disp, setDisp] = useState('num');
  const [l4, setL4] = useState(null); const [season, setSeason] = useState(null); const [note, setNote] = useState(null);
  const [stamp, setStamp] = useState(Date.now());
  const [glN, setGlN] = useState(0); const [gl, setGl] = useState(null);
  const matchedMode = !!p2 && (time === 'firstn' || time === 'lastn');
  const totalGames = (d) => (d.rows || []).reduce((a, r) => a + (+r.games || 0), 0);
  const matched = p2 && A.rows && B.rows ? Math.min(totalGames(A), totalGames(B)) : 0;
  const N = glN && glN < matched ? glN : matched;
  useEffect(() => { setGlN(0); }, [p1 && p1.id, p2 && p2.id]);
  useEffect(() => { if (!p2 && matchedMode) setTime('career'); }, [p2]);
  useEffect(() => {
    if (!matchedMode || !p1 || !p2 || !N) { setGl(null); return; }
    let live = true; setGl({ loading: true });
    const pick = (rows) => { const r = time === 'lastn' ? rows.slice(-N) : rows.slice(0, N); return r.length ? { line: aggregate(r), from: r[0], to: r[r.length - 1], n: r.length } : null; };
    Promise.all([D.loadGames(p1.id, cur), D.loadGames(p2.id, cur)]).then(([a, b]) => live && setGl({ a: pick(a), b: pick(b) }), (e) => live && setGl({ err: String(e.message || e) }));
    return () => { live = false; };
  }, [matchedMode, time, p1 && p1.id, p2 && p2.id, N, cur]);

  const seasons = useMemo(() => {
    const s = new Set(); [A, B].forEach((x) => (x.rows || []).forEach((r) => s.add(r.season)));
    return [...s].sort((a, b) => b - a);
  }, [A.rows, B.rows]);
  // default time and group whenever player one changes
  useEffect(() => {
    if (!A.rows) return;
    const playedNow = A.rows.some((r) => r.season === cur);
    setTime(playedNow ? String(cur) : 'career');
    const car = aggregate(A.rows); setGroup(defaultGroup(p1 && p1.pos, car));
  }, [A.rows]);
  useEffect(() => { if (time === 'l4' && !l4) D.loadLast4().then(setL4, () => {}); }, [time]);
  const seasonYear = time && /^\d{4}$/.test(time) ? +time : time === 'l4' ? cur : null;
  useEffect(() => { if (seasonYear) D.loadSeason(seasonYear).then((s) => { setSeason({ y: seasonYear, rows: s }); setStamp(Date.now()); }, () => {}); else setSeason(null); }, [seasonYear]);
  const l4Rows = l4 && l4.__o;

  const lineA = useMemo(() => (matchedMode ? (gl && gl.a ? gl.a.line : null) : lineFor(A, time, l4)), [A, time, l4, gl, matchedMode]);
  const lineB = useMemo(() => (!p2 ? null : matchedMode ? (gl && gl.b ? gl.b.line : null) : lineFor(B, time, l4)), [B, time, l4, p2, gl, matchedMode]);
  const weeks = time === 'l4' ? 4 : seasonYear === cur ? (meta && meta.week) || 17 : seasonYear && seasonYear >= 2021 ? 17 : 16;
  const poolRows = useMemo(() => {
    if (!group) return null;
    if (time === 'l4') return l4Rows ? pool(l4Rows, group, weeks) : null;
    if (season && season.y === seasonYear) return pool(season.rows, group, weeks);
    return null;
  }, [group, time, l4Rows, season, seasonYear, weeks]);

  const groups = useMemo(() => {
    const g = new Set([...groupsWithData(aggregate(A.rows || [])), ...groupsWithData(aggregate(B.rows || []))]);
    return GROUP_ORDER.filter((x) => g.has(x));
  }, [A.rows, B.rows]);
  const G = group && GROUPS[group];
  const stats = G ? (mode === 'std' ? G.std : G.adv) : [];

  if (!p1) {
    return (
      <>
        <Search index={index} slot="Player" placeholder="Search any player since 1999" onPick={(p) => { D.recent(p.id); setP1(p); }} />
        <div className="empty">Search for a quarterback, back, receiver, defender or kicker.<br />Add a second player to compare them side by side.</div>
      </>
    );
  }
  const timeLabel = (t) => (t === 'career' ? 'Career' : t === 'l4' ? `Last 4 weeks` : t === 'firstn' ? `First ${N} games` : t === 'lastn' ? `Last ${N} games` : `${t} season${+t === cur ? ' to date' : ''}`);
  const glSpan = (x) => (x ? (x.from.season === x.to.season ? `${x.from.season} wk ${x.from.week}\u2013${x.to.week}` : `${x.from.season}\u2013${String(x.to.season).slice(2)}`) : '\u2014');
  const timeOpts = [
    ...(seasons.includes(cur) ? [{ v: String(cur), l: `${cur} season`, s: meta && meta.week ? `through week ${meta.week}` : null }] : []),
    ...(seasons.includes(cur) && l4 !== false ? [{ v: 'l4', l: 'Last 4 weeks', s: meta && meta.week ? `weeks ${Math.max(1, meta.week - 3)}–${meta.week}` : null }] : []),
    { v: 'career', l: 'Career', s: 'regular season since 1999' },
    ...(p2 && N ? [{ v: 'firstn', l: `First ${N} games`, s: N === matched ? 'Matched from each debut' : 'From each debut' }, { v: 'lastn', l: `Last ${N} games`, s: N === matched ? 'Matched, most recent' : 'Most recent' }] : []),
    ...seasons.filter((y) => y !== cur).map((y) => ({ v: String(y), l: `${y} season` })),
  ];
  const compare = !!(p2 && lineB !== undefined);
  const val = (s, line) => (line ? s[2](line) : null);
  const qualified = (line) => line && G && (time === 'career' || G.vol(line) >= G.min(weeks));
  const pc = (s, line) => (poolRows && qualified(line) && s[4] !== 0 ? percentile(poolRows, s, val(s, line)) : null);
  const small = (line) => line && time !== 'career' && !matchedMode && G && G.vol(line) < G.min(weeks);
  const careerSpan = (data) => (data.rows && data.rows.length ? `${data.rows[0].season}–${data.rows[data.rows.length - 1].season}` : '');
  const preStats = (data) => data.info && data.info.r && data.info.r < 1999;
  const det = (p, data) => [p.pos, p.team ? teamName(p.team) : null, data.info && data.info.d ? `Draft ${data.info.d[0]} R${data.info.d[1]}` : 'Undrafted', p.active ? null : 'retired'].filter(Boolean).join(' · ');
  const hofA = hof && hof[p1.id]; const hofB = p2 && hof && hof[p2.id];

  // share builders
  const pdfSpec = () => {
    const cols = [{ label: 'Stat' }, { label: last(p1.name), num: true }, ...(compare ? [{ label: last(p2.name), num: true }] : [])];
    const rows = stats.map((s) => ({ cells: [{ v: s[1] }, { v: fmt(val(s, lineA), s[3]), sub: !compare && pc(s, lineA) != null ? `${pc(s, lineA)}th pct` : null }, ...(compare ? [{ v: fmt(val(s, lineB), s[3]) }] : [])] }));
    return {
      title: compare ? `${p1.name} vs ${p2.name}` : p1.name,
      subtitle: `${G.label} — ${timeLabel(time)}`,
      meta: [mode === 'std' ? 'Standard' : 'Advanced', time === 'career' ? careerSpan(A) : null, meta && seasonYear === cur ? `Through week ${meta.week}` : null].filter(Boolean).join(' · '),
      columns: cols, rows,
      footer: 'EPA and CPOE from nflverse play-by-play. Percentiles compare qualified players in the same window. Regular season only.',
      players: [{ id: p1.id, name: p1.name, line: det(p1, A) }, ...(compare ? [{ id: p2.id, name: p2.name, line: det(p2, B) }] : [])],
    };
  };
  const textOut = () => {
    const head = compare ? `${p1.name} vs ${p2.name}` : `${p1.name} (${[p1.pos, teamName(p1.team)].filter(Boolean).join(', ')})`;
    const body = stats.map((s) => `${s[1]}: ${fmt(val(s, lineA), s[3])}${compare ? ` | ${fmt(val(s, lineB), s[3])}` : ''}`).join('\n');
    return `${head}\n${G.label}, ${timeLabel(time)}\n\n${body}\n\nvia Gridiron`;
  };
  const flags = !compare && poolRows ? reads(group, lineA, poolRows) : [];

  return (
    <>
      <Search index={index} slot="Player one" value={p1} onClear={() => { setP1(null); }} onPick={setP1} />
      <Search index={index} slot="Compare with" tone="b" value={p2} placeholder="Add a player to compare" onClear={() => setP2(null)} onPick={(p) => { D.recent(p.id); setP2(p); }} />

      <div className="plate">
        <div className="whead"><Shot player={p1} info={A.info} tone="a" /><div><h2 className="nm a">{p1.name}</h2><div className="det">{det(p1, A)}</div></div></div>
        {p2 && <><div className="vs">versus</div><div className="whead"><Shot player={p2} info={B.info} tone="b" /><div><h2 className="nm b">{p2.name}</h2><div className="det">{det(p2, B)}</div></div></div></>}
      </div>
      {hofA && <HofCard h={hofA} meta={meta} name={p1.name} tone={p2 ? 'a' : ''} onDef={(k) => openDef(k)} season={cur} />}
      {hofB && <HofCard h={hofB} meta={meta} name={p2.name} tone="b" onDef={(k) => openDef(k)} season={cur} />}

      {(A.loading || (p2 && B.loading) || !group || !time) ? <Loader cap="Loading his career" /> : A.err ? <div className="err">Couldn't load this player ({A.err}).</div> : (
        <>
          <div className="meta-line">
            <Select label="Stat group" value={group} onChange={setGroup} options={groups.map((g) => ({ v: g, l: GROUPS[g].label }))} />
            <Select label="Time" value={time} onChange={setTime} options={timeOpts} />
          </div>
          {matchedMode && p2 && (
            <div className="glctl">
              <div className="chiprow">
                {[[matched, `Matched (${matched} G)`], ...[17, 8, 4].filter((x) => x < matched).map((x) => [x, `${x} G`])].map(([v, l]) => (
                  <button key={v} className="sortchip" data-on={v === N ? 1 : 0} onClick={() => setGlN(v === matched ? 0 : v)}>{l}</button>
                ))}
              </div>
            </div>
          )}
          <div className="meta-line">
            <button className="sharebtn" onClick={() => shareText(textOut(), p1.name, setNote)}>Text</button>
            <button className="sharebtn" onClick={() => sharePdf(pdfSpec(), setNote)}>PDF</button>
            {note && <span className="sharenote">{note}</span>}
            <span className="stamp"><span className="stampdot" />{matchedMode ? (gl && gl.a ? `${glSpan(gl.a)} vs ${glSpan(gl.b)}` : 'Loading game logs') : seasonYear === cur ? `Week ${meta.week} · ${ago(stamp)}` : time === 'career' ? (preStats(A) ? 'Stats since 1999' : careerSpan(A)) : timeLabel(time)}</span>
          </div>
          <Rail value={mode} onChange={setMode} options={[['std', 'Standard'], ['adv', 'Advanced']]} />
          {time !== 'career' && !matchedMode && <Rail value={disp} onChange={setDisp} options={[['num', 'Numbers'], ['bars', 'Bars']]} />}

          {flags.length > 0 && (
            <div className="read"><h4>What stands out</h4>{flags.map((f, i) => <p className="flag" key={i}><b>{f[0]}</b> {f[1]}</p>)}</div>
          )}
          {!lineA && !(matchedMode && gl && gl.loading) && <div className="empty">{p1.name} has no {G.label.toLowerCase()} in this window.</div>}

          {lineA && !compare && (
            <div className="rows">
              {small(lineA) && <div className="chip">Small sample: {G.vol(lineA)} {G.vlabel}, below the {G.min(weeks)} needed for percentiles</div>}
              {stats.map((s) => {
                const v = val(s, lineA); const p = pc(s, lineA); const t = tier(p);
                if (disp === 'bars' && time !== 'career') {
                  return (
                    <div className="prow" key={s[0]}>
                      <div className="ptop"><button className="lbl" onClick={() => openDef(s[0])}>{s[1]}</button><span className="val">{fmt(v, s[3])}</span></div>
                      <div className="pwrap"><div className="ptrack"><div className="ptick" /><div className="pfill" data-t={t} style={{ width: `${p == null ? 0 : Math.max(2, p)}%` }} /></div><span className="pnum" data-t={t}>{p == null ? '—' : p}</span></div>
                    </div>
                  );
                }
                return (
                  <div className="row" key={s[0]}>
                    <button className="lbl" onClick={() => openDef(s[0])}>{s[1]}</button>
                    <span className="val">{fmt(v, s[3])}{p != null && <small className="vpct" data-t={t}>{p}</small>}</span>
                  </div>
                );
              })}
              {time === 'career' && preStats(A) && <p className="note">His career began before 1999, which is as far back as this data goes. Career totals here cover 1999 on.</p>}
            </div>
          )}

          {compare && (
            <div className="rows">
              <div className="colhead">
                <div className="colname l"><span className="colswatch a" />{last(p1.name)}<small>{time === 'career' ? careerSpan(A) : matchedMode ? glSpan(gl && gl.a) : timeLabel(time)}</small></div>
                <div />
                <div className="colname r"><span className="colswatch b" />{last(p2.name)}<small>{time === 'career' ? careerSpan(B) : matchedMode ? glSpan(gl && gl.b) : timeLabel(time)}</small></div>
              </div>
              {stats.map((s) => {
                const a = val(s, lineA); const b = val(s, lineB);
                const winA = a != null && b != null && s[4] !== 0 && (s[4] > 0 ? a > b : a < b); const winB = a != null && b != null && s[4] !== 0 && (s[4] > 0 ? b > a : b < a);
                const pa = pc(s, lineA); const pb = pc(s, lineB);
                const bars = disp === 'bars' && time !== 'career';
                return (
                  <div className="crow" key={s[0]}>
                    <div className="cnums">
                      <span className={`cnum l ${winA ? 'win' : ''}`}>{fmt(a, s[3])}</span>
                      <button className="cmid" onClick={() => openDef(s[0])}>{s[1]}</button>
                      <span className={`cnum r ${winB ? 'win' : ''}`}>{fmt(b, s[3])}</span>
                    </div>
                    {bars && (
                      <div className="bars">
                        <div><div className="track l"><div className="fill a" style={{ width: `${pa || 0}%` }} /></div><div className="cpct l" data-t={tier(pa)}>{pa == null ? '' : `${pa}th`}</div></div>
                        <div />
                        <div><div className="track"><div className="fill b" style={{ width: `${pb || 0}%` }} /></div><div className="cpct r" data-t={tier(pb)}>{pb == null ? '' : `${pb}th`}</div></div>
                      </div>
                    )}
                  </div>
                );
              })}
              {!lineB && <p className="note">{p2.name} has no {G.label.toLowerCase()} in this window.</p>}
            </div>
          )}
          {matchedMode && gl && gl.loading && <Loader cap="Loading game logs" />}
          {matchedMode && gl && gl.err && <div className="err">Couldn't load game logs ({gl.err}).</div>}
          {matchedMode && gl && gl.a && <p className="note">Each player's {time === 'firstn' ? 'first' : 'most recent'} {N} regular-season games with a recorded stat ({p1.name}: {glSpan(gl.a)}; {p2.name}: {glSpan(gl.b)}). Rate stats are recomputed from those games; target share and similar shares are averaged per game.{[A, B].some(preStats) ? ' Game logs start in 1999, so for a player who debuted earlier, "first games" begin in 1999.' : ''}</p>}
          {[lineA, lineB].some((l) => l && l.__gaps && l.__gaps.length) && <p className="note">The source data has no {((g) => (g.length < 2 ? g.join('') : `${g.slice(0, -1).join(', ')} or ${g[g.length - 1]}`))([...new Set([lineA, lineB].flatMap((l) => (l && l.__gaps) || []))])} for some seasons in this window ({meta && meta.gaps ? [meta.gaps.targets.length && `targets ${meta.gaps.targets[0]}\u2013${meta.gaps.targets[meta.gaps.targets.length - 1]}`, meta.gaps.air.length && `air yards before ${meta.gaps.air[meta.gaps.air.length - 1] + 1}`, meta.gaps.cpoe.length && `CPOE before ${meta.gaps.cpoe[meta.gaps.cpoe.length - 1] + 1}`].filter(Boolean).join('; ') : ''}), so stats built on them show a dash.{group === 'pass' && [lineA, lineB].some((l) => l && l.__gaps && l.__gaps.includes('CPOE')) ? ' QB Score uses adjusted EPA alone there.' : ''}</p>}
          {time !== 'career' && !matchedMode && <p className="note">Percentiles compare players with at least {G.min(weeks)} {G.vlabel} in the same window{G === GROUPS.def ? ' at defensive positions' : ''}. Tap any stat for its definition.</p>}
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------- teams --
function TeamsPane({ meta, openDef }) {
  const cur = meta ? meta.season : null;
  const [year, setYear] = useState(cur); const [cf, setCf] = useState('NFL'); const [sort, setSort] = useState('winpct');
  const [rows, setRows] = useState(null); const [err, setErr] = useState(null); const [pins, setPins] = useState([]); const [note, setNote] = useState(null);
  useEffect(() => { if (cur && !year) setYear(cur); }, [cur]);
  useEffect(() => { if (!year) return; setRows(null); setErr(null); D.loadTeams(year).then(setRows, (e) => setErr(String(e.message || e))); }, [year]);
  const s = TEAM_STATS.find((x) => x[0] === sort);
  const list = useMemo(() => {
    if (!rows) return [];
    const r = rows.filter((t) => cf === 'NFL' || conf(t.team) === cf).map((t) => ({ ...t, v: s[2](t) }));
    r.sort((a, b) => (s[4] < 0 ? a.v - b.v : b.v - a.v));
    return r;
  }, [rows, cf, sort]);
  const max = Math.max(...list.map((t) => Math.abs(t.v)), 1e-9); const min = Math.min(...list.map((t) => t.v), 0);
  const scale = (v) => (min < 0 ? (v - min) / (Math.max(...list.map((t) => t.v)) - min || 1) : v / max);
  const togglePin = (t) => setPins((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t].slice(-2)));
  const pinned = pins.map((t) => list.find((x) => x.team === t) || (rows || []).find((x) => x.team === t)).filter(Boolean);
  const rec = (t) => `${t.w}-${t.l}${t.t ? `-${t.t}` : ''}`;
  const years = []; for (let y = cur; y >= (meta ? meta.first : 1999); y--) years.push(y);
  const spec = () => ({
    title: `${cf} teams — ${s[1]}`, subtitle: `${year} season${year === cur ? ` through week ${meta.week}` : ''}`, meta: s[4] < 0 ? 'Lowest first' : 'Highest first',
    pinned: pinned.map((t) => ({ label: teamFull(t.team, year), sub: `${rec(t)} · #${list.indexOf(t) + 1} of ${list.length}`, value: fmt(s[2](t), s[3]), num: s[2](t) })),
    columns: [{ label: '' }, { label: 'Team' }, { label: s[1], num: true }],
    rows: list.map((t, i) => ({ rank: true, hi: pins.includes(t.team), cells: [{ v: i + 1 }, { v: teamFull(t.team, year), sub: `${rec(t)} · ${division(t.team)}` }, { v: fmt(t.v, s[3]) }] })),
    footer: 'EPA from nflverse play-by-play. Regular season only.',
  });
  return (
    <>
      <div className="meta-line">
        <Select label="Season" value={year} onChange={(v) => setYear(+v)} options={years.map((y) => ({ v: y, l: `${y} season`, s: y === cur && meta ? `through week ${meta.week}` : null }))} />
        <Select label="Conference" value={cf} onChange={setCf} options={[{ v: 'NFL', l: 'All teams' }, { v: 'AFC', l: 'AFC' }, { v: 'NFC', l: 'NFC' }]} />
      </div>
      <div className="meta-line">
        <button className="sharebtn" onClick={() => shareText(`${cf} teams, ${s[1]} (${year})\n\n${list.map((t, i) => `${i + 1}. ${teamFull(t.team, year)} ${fmt(t.v, s[3])} (${rec(t)})`).join('\n')}\n\nvia Gridiron`, 'Teams', setNote)}>Text</button>
        <button className="sharebtn" onClick={() => sharePdf(spec(), setNote)}>PDF</button>
        {note && <span className="sharenote">{note}</span>}
      </div>
      <div className="range">Sort by</div>
      <div className="chiprow">
        {TEAM_STATS.map((x) => <button key={x[0]} className="sortchip" data-on={x[0] === sort ? 1 : 0} onClick={() => setSort(x[0])}>{x[1]}</button>)}
      </div>
      {pinned.length > 0 && (
        <div className="pinbox">
          <div className="pinhead"><span>Comparing</span><button className="pinclear" onClick={() => setPins([])}>Clear</button></div>
          {pinned.map((t) => (
            <div className="pinrow" key={t.team}><span className="tname">{teamFull(t.team, year)}<small>{rec(t)}</small></span><span className="pinrank">#{list.indexOf(t) + 1}</span><span className="tval">{fmt(s[2](t), s[3])}</span></div>
          ))}
          {pinned.length === 2 && <div className="pindiff">Difference: {fmt(Math.abs(s[2](pinned[0]) - s[2](pinned[1])), s[3].replace('s', ''))} <button className="xl" onClick={() => openDef(sort)}>what's {s[1]}?</button></div>}
        </div>
      )}
      {err && <div className="err">Couldn't load teams ({err}).</div>}
      {!rows && !err && <Loader cap="Loading teams" />}
      {list.map((t, i) => (
        <div className="teamrow" key={t.team} data-pin={pins.includes(t.team) ? 1 : 0} onClick={() => togglePin(t.team)} role="button" tabIndex={0}>
          <span className="trank">{i + 1}</span>
          <span className="tname">{teamFull(t.team, year)}<small>{rec(t)} {'·'} {division(t.team)}</small></span>
          <span className="tbar"><span className="tfill" data-top={i < 3 ? 1 : 0} style={{ width: `${Math.max(3, scale(t.v) * 100)}%`, display: 'block' }} /></span>
          <span className="tval">{fmt(t.v, s[3])}</span>
        </div>
      ))}
      {rows && <p className="note">Tap teams to compare two. Tap a stat name in the comparison for its definition.</p>}
    </>
  );
}

// ------------------------------------------------------------------- learn --
function LearnPane({ openDef }) {
  const [open, setOpen] = useState(0);
  return (
    <>
      <p className="note" style={{ paddingTop: 18 }}>Every stat in the app, in plain English. Tap one for what it measures, why it matters and how it's calculated.</p>
      {CATEGORIES.map(([cat, keys], i) => (
        <div className="cat" key={cat}>
          <button className="cathead" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>{cat}<span>{keys.length}</span></button>
          {open === i && <div className="catlist">{keys.filter((k) => DEFS[k]).map((k) => <button key={k} className="catitem" onClick={() => openDef(k)}><b>{DEFS[k].abbr || DEFS[k].n.split(' (')[0]}</b><i>{DEFS[k].w}</i></button>)}</div>}
        </div>
      ))}
    </>
  );
}

// ------------------------------------------------------------------ status --
function StatusPane({ meta, reloadData }) {
  const [upd, setUpd] = useState({ s: 'idle' }); const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 5000); return () => clearInterval(t); }, []);
  const check = async () => {
    setUpd({ s: 'checking' });
    try {
      const r = await fetch(`./index.html?t=${Date.now()}`, { cache: 'no-store' }); const h = await r.text();
      const m = h.match(/name="build" content="([^"]+)"/); const b = m && m[1];
      setUpd(b && b !== BUILD ? { s: 'available', b } : { s: 'current' });
    } catch (e) { setUpd({ s: 'error' }); }
  };
  const H = D.health;
  const rows = [['meta', 'Data index'], ['players', 'Player list'], ['season', 'Season stats'], ['career', 'Career stats'], ['teams', 'Team stats'], ['hof', 'Hall of Fame model']];
  return (
    <>
      <div className="range" style={{ marginTop: 18 }}>App</div>
      <div className="upd" data-p={upd.s}>
        <div className="updrow">
          <div className="updtext">Version <b>{BUILD}</b>
            <small>{upd.s === 'available' ? `Version ${upd.b} is available.` : upd.s === 'current' ? 'You have the latest version.' : upd.s === 'error' ? "Couldn't check. Are you online?" : upd.s === 'checking' ? 'Checking…' : 'Tap to see if there is a newer version.'}</small>
          </div>
          {upd.s === 'available'
            ? <button className="sharebtn noico" onClick={() => location.replace(`${location.pathname}?v=${upd.b}`)}>Reload</button>
            : <button className="sharebtn noico" onClick={check} disabled={upd.s === 'checking'}>Check for update</button>}
        </div>
      </div>
      <div className="range" style={{ marginTop: 22 }}>Data</div>
      <div className="strow"><span className="stk">Through</span><span className="stv">{meta ? `${meta.season} week ${meta.week}` : '—'}<small>{meta ? `Built ${new Date(meta.built.replace('Z', ':00Z')).toLocaleString()}` : ''}</small></span></div>
      {rows.map(([k, l]) => (
        <div className="strow" key={k}><span className="stk"><span className="stdot" data-s={H[k] ? (H[k].ok ? 'y' : 'n') : ''} />{l}</span><span className="stv">{H[k] ? (H[k].ok ? 'OK' : 'Failed') : 'Not loaded yet'}<small>{H[k] ? (H[k].ok ? ago(H[k].at) : H[k].err) : ''}</small></span></div>
      ))}
      <div className="meta-line"><button className="sharebtn noico" onClick={reloadData}>Refresh data</button></div>
      <p className="note">Stats: nflverse open data (play-by-play, player and team stats, rosters, draft history), regular season, 1999 on. Hall of Fame model inputs: Pro Football Reference honors and Approximate Value via nflverse, AP award winners. The data refreshes weekly during the season.</p>
      <p className="note"><a className="xl" href="../">Diamond for baseball {'→'}</a></p>
    </>
  );
}

// --------------------------------------------------------------------- app --
const ICONS = {
  players: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>,
  teams: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="8" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M2 20c1-3.5 3.3-5 6-5s5 1.5 6 5M14 15.5c.9-.4 1.9-.6 3-.6 2.3 0 4.2 1.4 5 4.1" /></svg>,
  learn: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M3 5.5C5.5 4 8.5 4 12 6c3.5-2 6.5-2 9-.5V19c-2.5-1.5-5.5-1.5-9 .5-3.5-2-6.5-2-9-.5z" /><path d="M12 6v13.5" /></svg>,
  status: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M2 12h4l3-7 5 14 3-7h5" /></svg>,
};

function readHash() { const h = new URLSearchParams(location.hash.slice(1)); return { tab: h.get('tab') || 'players', a: h.get('a'), b: h.get('b') }; }

function App() {
  const init = useMemo(readHash, []);
  const [tab, setTab] = useState(init.tab); const [meta, setMeta] = useState(null); const [index, setIndex] = useState(null); const [hof, setHof] = useState(null);
  const [err, setErr] = useState(null); const [defs, setDefs] = useState([]); const [p1, setP1] = useState(null); const [p2, setP2] = useState(null);
  const load = useCallback(async () => {
    setErr(null);
    try {
      const m = await D.loadMeta(); setGaps(m.gaps); setQbs(m.qbs); setMeta(m);
      const ix = await D.loadIndex(); setIndex(ix);
      if (init.a && ix.byId.get(init.a)) setP1((x) => x || ix.byId.get(init.a));
      if (init.b && ix.byId.get(init.b)) setP2((x) => x || ix.byId.get(init.b));
      D.loadHof().then(setHof, () => {});
    } catch (e) { setErr(String(e.message || e)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const h = new URLSearchParams(); if (tab !== 'players') h.set('tab', tab); if (p1) h.set('a', p1.id); if (p2) h.set('b', p2.id);
    const s = h.toString(); history.replaceState(null, '', s ? `#${s}` : location.pathname + location.search);
  }, [tab, p1, p2]);
  useEffect(() => { const b = document.getElementById('boot'); if (b) b.remove(); }, []);
  const openDef = (k) => DEFS[k] && setDefs([k]);
  const pickP1 = (p) => { if (p) D.recent(p.id); setP1(p); if (!p) setP2(null); };
  return (
    <div className="dmd">
      <div className="dmd-inner">
        <header className="mast"><h1>Gridiron</h1><span className="sub">NFL</span><a className="mastlink" href="../">Diamond</a></header>
        {err && <div className="err">Couldn't load the data ({err}). <button className="xl" onClick={load}>Try again</button></div>}
        {!index && !err && <Loader cap="Loading players" />}
        {index && tab === 'players' && <PlayerPane index={index} meta={meta} hof={hof} openDef={openDef} p1={p1} p2={p2} setP1={pickP1} setP2={setP2} />}
        {meta && tab === 'teams' && <TeamsPane meta={meta} openDef={openDef} />}
        {tab === 'learn' && <LearnPane openDef={openDef} />}
        {tab === 'status' && <StatusPane meta={meta} reloadData={() => { setIndex(null); setHof(null); load(); }} />}
      </div>
      <nav className="tabbar">
        {['players', 'teams', 'learn', 'status'].map((t) => (
          <button key={t} className="tab" data-on={tab === t ? 1 : 0} onClick={() => { setTab(t); window.scrollTo(0, 0); }} aria-current={tab === t ? 'page' : undefined}>
            <span className="tabico">{ICONS[t]}</span><span className="tablab">{t[0].toUpperCase() + t.slice(1)}</span>
          </button>
        ))}
      </nav>
      {defs.length > 0 && <DefSheet stack={defs} setStack={setDefs} />}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
