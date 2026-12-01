// GO7 app logic. Vanilla JS, hash-free internal router.
const State = {
  lang: localStorage.getItem("go7-lang") || "en",
  screen: "home",
  leagueSlug: "eng.1",
  matchesDate: new Date(),
  favorites: JSON.parse(localStorage.getItem("go7-favs") || "[]"),
  detail: null,       // { slug, id }
  detailTab: "summary",
  usingSample: false,
  offline: !navigator.onLine
};

const $ = sel => document.querySelector(sel);
const view = () => $("#view");
const t = k => (I18N[State.lang] && I18N[State.lang][k]) || I18N.en[k] || k;
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const locale = () => (State.lang === "ar" ? "ar-EG" : "en-GB");

function applyLang() {
  document.documentElement.lang = State.lang;
  document.documentElement.dir = State.lang === "ar" ? "rtl" : "ltr";
  $("#lang-toggle").textContent = State.lang === "ar" ? "English" : "عربي";
  document.title = State.lang === "ar" ? "GO7 - نتائج الكورة مباشرة" : "GO7 - Live Football Scores";
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
}

function saveFavs() { localStorage.setItem("go7-favs", JSON.stringify(State.favorites)); }
function isFav(id) { return State.favorites.some(f => f.id === id); }
function toggleFav(team) {
  if (isFav(team.id)) State.favorites = State.favorites.filter(f => f.id !== team.id);
  else State.favorites.push({ id: team.id, name: team.name, logo: team.logo });
  saveFavs();
}

// ---------- data loading with sample fallback ----------
async function loadAllScoreboards(dateKey) {
  const out = { matches: [], sample: false };
  const espnLeagues = LEAGUES.filter(l => l.src !== "af");
  const jobs = espnLeagues.map(l => Api.scoreboard(l.slug, dateKey).then(d => ({ l, d })).catch(() => null));
  const res = await Promise.all(jobs);
  let ok = 0;
  for (const r of res) {
    if (!r || !r.d) continue;
    ok++;
    const evs = (r.d.events || []).map(e => normEvent(e, r.l.slug));
    out.matches.push(...evs);
  }
  // Egyptian Premier League via API-Football (only when the user added a free key)
  if (afKey()) {
    try {
      const af = await Api.afFixtures(dateKey);
      (af.response || []).forEach(f => out.matches.push(normAfFixture(f)));
      out.egyOk = true;
    } catch (e) { out.egyErr = true; }
  }
  if (ok === 0 && !out.egyOk) { out.sample = true; out.matches = SAMPLE.matches; }
  return out;
}

// Egypt national team: next match and last results from ESPN's NT schedule.
async function loadEgyptNT() {
  try {
    const d = await Api.egyptNT();
    const evs = (d.events || []).map(e => normEvent(e, "nt")).filter(m => m.home.id === String(EGYPT_NT_ID) || m.away.id === String(EGYPT_NT_ID));
    const now = Date.now();
    const next = evs.filter(m => m.state !== "post" && new Date(m.date) >= now - 3 * 3600e3).sort((a, b) => new Date(a.date) - new Date(b.date))[0] || null;
    const last = evs.filter(m => m.state === "post").sort((a, b) => new Date(b.date) - new Date(a.date));
    return { next, last: last.slice(0, 3), sample: false };
  } catch (e) { return { next: null, last: [], sample: false, err: true }; }
}
async function loadStandings(slug) {
  try {
    const d = await Api.standings(slug);
    const groups = [];
    for (const ch of (d.children || [])) {
      const entries = (((ch.standings || {}).entries) || []).map(en => {
        const stats = {}; (en.stats || []).forEach(s => { stats[s.name] = s; });
        const v = n => { const s = stats[n]; return s ? (s.displayValue != null ? s.displayValue : s.value) : "-"; };
        return {
          pos: v("rank"), id: en.team.id,
          team: en.team.shortDisplayName || en.team.displayName,
          logo: (en.team.logos && en.team.logos[0] && en.team.logos[0].href) || "",
          p: v("gamesPlayed"), w: v("wins"), d: v("ties"), l: v("losses"),
          gd: v("pointDifferential"), pts: v("points")
        };
      });
      groups.push({ name: ch.name || "", entries });
    }
    if (!groups.length) throw new Error("empty");
    return { groups, sample: false };
  } catch (e) {
    if (slug === "eng.1") return { groups: [{ name: "", entries: SAMPLE.standings.entries }], sample: true };
    return { groups: [], unavailable: true, sample: false };
  }
}
// Egyptian Premier League via 365Scores: free, keyless, CORS-enabled public endpoint (competition 552).
const EGY365_BASE = "https://webws.365scores.com/web/";
const egy365Q = () => "?appTypeId=5&langId=" + (State.lang === "ar" ? 27 : 1) + "&competitions=552";
async function loadEgypt365() {
  try {
    const q = egy365Q();
    const d = await cachedJson("go7-egy365-" + State.lang, 5 * 60e3, async () => {
      const [st, cur] = await Promise.all([
        fetchJson(EGY365_BASE + "standings/" + q),
        fetchJson(EGY365_BASE + "games/current/" + q)
      ]);
      return { st, cur };
    });
    const block = ((d.st || {}).standings || [])[0] || {};
    const entries = (block.rows || []).map(r => {
      const c = r.competitor || {};
      const diff = (r.ratio != null) ? r.ratio : ((r.for != null && r.against != null) ? r.for - r.against : null);
      const gd = diff == null ? "-" : (diff > 0 ? "+" + diff : String(diff));
      return {
        pos: r.position, id: c.id, team: c.name, logo: "",
        p: r.gamePlayed, w: r.gamesWon, d: (r.gamesEven != null ? r.gamesEven : (r.gamesDrawn != null ? r.gamesDrawn : 0)),
        l: r.gamesLost, gd: gd,
        pts: r.points != null ? Math.round(r.points) : "-"
      };
    });
    const games = ((d.cur || {}).games || []).map(g => ({
      home: (g.homeCompetitor || {}).name, away: (g.awayCompetitor || {}).name,
      hs: (g.homeCompetitor || {}).score, as: (g.awayCompetitor || {}).score,
      time: g.startTime, status: g.statusText, sg: g.statusGroup
    }));
    if (!entries.length) throw new Error("empty");
    const upcoming = games.filter(g => g.sg !== 4)
      .sort((a, b) => String(a.time).localeCompare(String(b.time))).slice(0, 8);
    const results = games.filter(g => g.sg === 4)
      .sort((a, b) => String(b.time).localeCompare(String(a.time))).slice(0, 8);
    return { groups: [{ name: "", entries }], upcoming, results, sample: false };
  } catch (e) { return { unavailable: true }; }
}
function egyGameRow(g) {
  const dt = g.time ? new Date(g.time) : null;
  const when = dt ? dt.toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  const mid = g.sg === 4 ? (g.hs != null ? g.hs : "") + " - " + (g.as != null ? g.as : "") : when;
  return `<div class="result-row" style="cursor:default">
    <div class="result-team"><span class="tname">${esc(g.home)}</span></div>
    <div class="result-score" dir="ltr">${esc(mid)}</div>
    <div class="result-team name-end"><span class="tname">${esc(g.away)}</span></div>
  </div>`;
}
async function loadAfStandings() {
  if (!afKey()) return { groups: [], noKey: true, sample: false };
  try {
    const d = await Api.afStandings();
    const league = (d.response || [])[0];
    const tables = (league && league.league && league.league.standings) || [];
    const groups = tables.map(tb => ({
      name: "",
      entries: tb.map(r => ({
        pos: r.rank, id: String(r.team && r.team.id), team: r.team && r.team.name,
        logo: (r.team && r.team.logo) || "",
        p: r.all && r.all.played, w: r.all && r.all.win, d: r.all && r.all.draw, l: r.all && r.all.lose,
        gd: r.goalsDiff, pts: r.points
      }))
    }));
    if (!groups.length) throw new Error("empty");
    return { groups, sample: false };
  } catch (e) { return { groups: [], unavailable: true, sample: false }; }
}
async function loadNews(slug) {
  try {
    const d = await Api.news(slug);
    const arts = (d.articles || []).map(a => ({
      headline: a.headline, description: a.description || "",
      published: a.published, image: (a.images && a.images[0] && a.images[0].url) || "",
      link: (a.links && a.links.web && a.links.web.href) || ""
    }));
    if (!arts.length) throw new Error("empty");
    return { arts, sample: false };
  } catch (e) { return { arts: SAMPLE.news, sample: true }; }
}

// ---------- shared renderers ----------
function sampleBadge(show) { return show ? `<span class="sample-badge">${esc(t("sample"))}</span>` : ""; }

function matchCard(m, full) {
  const isLive = m.state === "in";
  const isPre = m.state === "pre";
  const dt = m.date ? new Date(m.date) : null;
  const timeStr = dt ? dt.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) : "";
  let mid;
  if (isLive) mid = `<div class="mscore" dir="ltr">${esc(m.home.score ?? 0)} - ${esc(m.away.score ?? 0)}</div>`;
  else if (isPre) mid = `<div class="mscore sched">${esc(timeStr)}</div>`;
  else mid = `<div class="mscore" dir="ltr">${esc(m.home.score ?? "")} - ${esc(m.away.score ?? "")}</div>`;
  const scorers = (side) => (side || []).slice(0, 3).map(g => `⚽ ${esc(g.who)} ${esc(g.min)}`).join("<br>");
  return `<div class="match-card${full ? " full" : ""}" data-match="${esc(m.slug)}|${esc(m.id)}">
    <div class="match-league"><span>${esc(m.leagueName)}</span>
      ${isLive ? `<span class="match-minute"><span class="live-dot"></span>${esc(m.minute)}</span>` : `<span>${isPre ? esc(m.statusShort !== "Scheduled" ? m.statusShort : timeStr) : esc(m.statusShort || t("ft"))}</span>`}
    </div>
    <div class="match-teams">
      <div class="mteam">${m.home.logo ? `<img src="${esc(m.home.logo)}" alt="" loading="lazy" onerror="this.style.display='none'">` : ""}<span>${esc(m.home.name)}</span></div>
      ${mid}
      <div class="mteam">${m.away.logo ? `<img src="${esc(m.away.logo)}" alt="" loading="lazy" onerror="this.style.display='none'">` : ""}<span>${esc(m.away.name)}</span></div>
    </div>
    ${(m.homeGoals.length || m.awayGoals.length) ? `<div class="match-scorers"><div>${scorers(m.homeGoals)}</div><div style="text-align:end">${scorers(m.awayGoals)}</div></div>` : ""}
  </div>`;
}

function teamBadge(team) {
  const initials = (team.name || "?").replace(/[^\p{L}\s]/gu, "").trim().split(/\s+/).slice(0, 3).map(w => w[0]).join("").toUpperCase().slice(0, 3);
  return `<span class="logo-ph" style="width:34px;height:34px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:#132c52;border:1px solid #24406b;color:#cfe0f5;font-size:10px;font-weight:800;letter-spacing:.5px">${esc(initials || "?")}</span>`;
}
function fixtureCard(m) {
  const dt = m.date ? new Date(m.date) : null;
  return `<div class="fixture-card" data-match="${esc(m.slug)}|${esc(m.id)}">
    <div class="fl">${esc(m.leagueName)}</div>
    <div class="fixture-teams">
      ${m.home.logo ? `<img src="${esc(m.home.logo)}" alt="" loading="lazy" onerror="this.style.display='none'">` : teamBadge(m.home)}
      <span class="vs">×</span>
      ${m.away.logo ? `<img src="${esc(m.away.logo)}" alt="" loading="lazy" onerror="this.style.display='none'">` : teamBadge(m.away)}
    </div>
    <div class="fixture-names">${esc(m.home.name)} × ${esc(m.away.name)}</div>
    <div class="fixture-time">${dt ? dt.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) : ""}</div>
  </div>`;
}

function resultRow(m) {
  return `<div class="result-row" data-match="${esc(m.slug)}|${esc(m.id)}">
    <div class="result-team">${m.home.logo ? `<img src="${esc(m.home.logo)}" alt="" loading="lazy" onerror="this.style.display='none'">` : ""}<span class="tname">${esc(m.home.name)}</span></div>
    <div class="result-score" dir="ltr">${esc(m.home.score ?? "")} - ${esc(m.away.score ?? "")} <span class="result-ft">${esc(m.statusShort || t("ft"))}</span></div>
    <div class="result-team name-end"><span class="tname">${esc(m.away.name)}</span>${m.away.logo ? `<img src="${esc(m.away.logo)}" alt="" loading="lazy" onerror="this.style.display='none'">` : ""}</div>
  </div>`;
}

function standingsTable(group, showFav) {
  const rows = group.entries.map(e => `
    <tr>
      <td class="pos"><span class="pos-badge${e.pos <= 4 ? " ucl" : (e.pos >= 18 ? " rel" : "")}">${esc(e.pos)}</span></td>
      <td class="team"><div class="tcell">${e.logo ? `<img src="${esc(e.logo)}" alt="" loading="lazy" onerror="this.style.display='none'">` : ""}<span>${esc(e.team)}</span>${showFav ? `<span class="fav-star" data-fav="${esc(e.id)}|${esc(e.team)}|${esc(e.logo)}">${isFav(String(e.id)) ? "★" : "☆"}</span>` : ""}</div></td>
      <td>${esc(e.p)}</td><td>${esc(e.w)}</td><td>${esc(e.d)}</td><td>${esc(e.l)}</td><td>${esc(e.gd)}</td><td><strong>${esc(e.pts)}</strong></td>
    </tr>`).join("");
  return `<table class="stand"><thead><tr>
    <th>${esc(t("th.pos"))}</th><th style="text-align:start">${esc(t("th.team"))}</th><th>${esc(t("th.p"))}</th><th>${esc(t("th.w"))}</th><th>${esc(t("th.d"))}</th><th>${esc(t("th.l"))}</th><th>${esc(t("th.gd"))}</th><th>${esc(t("th.pts"))}</th>
  </tr></thead><tbody>${rows}</tbody></table>`;
}

function leagueChips(active) {
  return `<div class="hrow">${LEAGUES.map(l => `
    <div class="league-chip${l.slug === active ? " active" : ""}" data-league="${esc(l.slug)}">
      <img src="${esc(l.logo)}" alt="" loading="lazy" onerror="this.style.display='none'"><span>${esc(leagueName(l, State.lang))}</span>
    </div>`).join("")}</div>`;
}

function newsCard(a) {
  const dt = a.published ? new Date(a.published) : null;
  const when = dt ? dt.toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  return `<div class="news-card" data-link="${esc(a.link || "")}">
    ${a.image ? `<img src="${esc(a.image)}" alt="" loading="lazy" onerror="this.style.display='none'">` : ""}
    <div class="news-body"><div class="news-head">${esc(a.headline)}</div><div class="news-time">${esc(when)}</div></div>
  </div>`;
}

// ---------- screens ----------
async function renderHome() {
  const v = view();
  v.innerHTML = `<div class="loading">${esc(t("loading"))}</div>`;
  const todayKey = fmtDateKey(new Date());
  const yest = new Date(); yest.setDate(yest.getDate() - 1);
  const [today, yd, st, nw, nt] = await Promise.all([
    loadAllScoreboards(todayKey), loadAllScoreboards(fmtDateKey(yest)),
    loadStandings(State.leagueSlug), loadNews(State.leagueSlug), loadEgyptNT()
  ]);
  const sample = today.sample || st.sample;
  const live = today.matches.filter(m => m.state === "in");
  const fixtures = today.matches.filter(m => m.state === "pre").sort((a, b) => new Date(a.date) - new Date(b.date));
  const seen = new Set();
  const results = [...today.matches.filter(m => m.state === "post"), ...yd.matches.filter(m => m.state === "post")]
    .filter(m => { if (seen.has(m.id)) return false; seen.add(m.id); return true; })
    .sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 8);
  const favs = State.favorites;

  v.innerHTML = `
    ${State.offline ? `<div class="err-note">${esc(t("offline"))}</div>` : ""}
    ${sample ? `<div class="err-note">${esc(t("sample_note"))}${sampleBadge(true)}</div>` : ""}

    <div class="section">
      <div class="section-head"><div class="section-title"><img src="${EGYPT_FLAG}" alt="" style="width:20px;height:20px;object-fit:contain" onerror="this.style.display='none'"> ${esc(t("sec.egypt"))}</div></div>
      ${nt.next ? `<div class="lg-group-head" style="margin-top:0">${esc(t("egypt.next"))}</div>` + matchCard(nt.next, true) : ""}
      ${nt.last.length ? `<div class="lg-group-head">${esc(t("egypt.last"))}</div>` + nt.last.map(resultRow).join("") : ""}
      ${!nt.next && !nt.last.length ? `<div class="empty-note">${esc(t("error"))}</div>` : ""}
      ${afKey() ? "" : `<div class="empty-note" style="cursor:default">${esc(State.lang === "ar" ? "الدوري المصري الممتاز: الجدول والمباريات في صفحة الدوريات." : "Egyptian Premier League: the table and fixtures are on the Leagues screen.")}</div>`}
    </div>

    <div class="section">
      <div class="section-head"><div class="section-title">${live.length ? '<span class="live-dot"></span>' : ""}${esc(t("sec.live"))}${sampleBadge(today.sample)}</div><button class="see-all" data-go="matches">${esc(t("seeall"))}</button></div>
      ${live.length ? `<div class="hrow">${live.map(m => matchCard(m)).join("")}</div>` : `<div class="empty-note">${esc(t("nolive"))}</div>`}
    </div>

    <div class="section">
      <div class="section-head"><div class="section-title">🗓️ ${esc(t("sec.fixtures"))}</div><button class="see-all" data-go="matches">${esc(t("seeall"))}</button></div>
      ${fixtures.length ? `<div class="hrow">${fixtures.slice(0, 10).map(fixtureCard).join("")}</div>` : `<div class="empty-note">${esc(t("nofixtures"))}</div>`}
    </div>

    <div class="section">
      <div class="section-head"><div class="section-title">🏆 ${esc(t("sec.leagues"))}</div></div>
      ${leagueChips(State.leagueSlug)}
    </div>

    <div class="section">
      <div class="section-head"><div class="section-title">📊 ${esc(t("sec.results"))}${sampleBadge(today.sample && yd.sample)}</div></div>
      ${results.length ? results.map(resultRow).join("") : `<div class="empty-note">${esc(t("noresults"))}</div>`}
    </div>

    <div class="section">
      <div class="section-head"><div class="section-title">📈 ${esc(t("sec.standings"))}${sampleBadge(st.sample)}</div><button class="see-all" data-go="leagues">${esc(t("seeall"))}</button></div>
      <div class="table-card">${standingsTable(st.groups[0], true)}</div>
    </div>

    <div class="section">
      <div class="section-head"><div class="section-title">⭐ ${esc(t("sec.myteams"))}</div></div>
      ${favs.length ? `<div class="hrow">${favs.map(f => `<div class="myteam-chip" data-unfav="${esc(f.id)}">${f.logo ? `<img src="${esc(f.logo)}" alt="" onerror="this.style.display='none'">` : ""}<span>${esc(f.name)}</span></div>`).join("")}</div>` : `<div class="empty-note">${esc(t("noteams"))}</div>`}
    </div>

    <div class="section">
      <div class="section-head"><div class="section-title">📰 ${esc(t("sec.news"))}${sampleBadge(nw.sample)}</div><button class="see-all" data-go="news">${esc(t("seeall"))}</button></div>
      ${nw.arts.slice(0, 3).map(newsCard).join("")}
    </div>`;
}

async function renderMatches() {
  const v = view();
  const d = State.matchesDate;
  const label = d.toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
  v.innerHTML = `
    <div class="date-bar">
      <button data-day="-1">‹</button>
      <div class="date-label">${esc(label)}<small>${esc(sameDay(d, new Date()) ? t("today") : sameDay(d, addDays(new Date(), -1)) ? t("yesterday") : sameDay(d, addDays(new Date(), 1)) ? t("tomorrow") : "")}</small></div>
      <button data-day="1">›</button>
    </div>
    <div class="loading">${esc(t("loading"))}</div>`;
  const { matches, sample } = await loadAllScoreboards(fmtDateKey(d));
  const byLeague = {};
  matches.forEach(m => { (byLeague[m.slug] = byLeague[m.slug] || []).push(m); });
  let html = `
    <div class="date-bar">
      <button data-day="-1">‹</button>
      <div class="date-label">${esc(label)}<small>${esc(sameDay(d, new Date()) ? t("today") : sameDay(d, addDays(new Date(), -1)) ? t("yesterday") : sameDay(d, addDays(new Date(), 1)) ? t("tomorrow") : "")}</small></div>
      <button data-day="1">›</button>
    </div>
    ${sample ? `<div class="err-note">${esc(t("sample_note"))}${sampleBadge(true)}</div>` : ""}`;
  if (!matches.length) html += `<div class="empty-note">${esc(t("nofixtures"))}</div>`;
  for (const l of LEAGUES) {
    const ms = byLeague[l.slug];
    if (!ms || !ms.length) continue;
    ms.sort((a, b) => new Date(a.date) - new Date(b.date));
    html += `<div class="lg-group-head"><img src="${esc(l.logo)}" alt="" onerror="this.style.display='none'">${esc(leagueName(l, State.lang))}</div>`;
    html += ms.map(m => matchCard(m, true)).join("");
  }
  v.innerHTML = html;
}
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function sameDay(a, b) { return fmtDateKey(a) === fmtDateKey(b); }

async function renderLeagues() {
  const v = view();
  const head = `<div class="section"><div class="section-head"><div class="section-title">🏆 ${esc(t("sec.leagues"))}</div></div>${leagueChips(State.leagueSlug)}</div>`;
  v.innerHTML = head + `<div class="loading">${esc(t("loading"))}</div>`;
  if (State.leagueSlug === "af:233") {
    const st = afKey() ? await loadAfStandings() : await loadEgypt365();
    if (st.groups && st.groups.length) {
      v.innerHTML = head +
        st.groups.map(g => `<div class="table-card" style="margin-bottom:14px">${standingsTable(g, true)}</div>`).join("") +
        ((st.upcoming && st.upcoming.length) ? `<div class="section"><div class="section-head"><div class="section-title">🗓️ ${esc(t("nav.matches"))}</div></div>${st.upcoming.map(egyGameRow).join("")}</div>` : "") +
        ((st.results && st.results.length) ? `<div class="section"><div class="section-head"><div class="section-title">📊 ${esc(t("sec.results"))}</div></div>${st.results.map(egyGameRow).join("")}</div>` : "");
      return;
    }
    v.innerHTML = head + (st.noKey
      ? `<div class="empty-note" data-go="egypt-setup" style="cursor:pointer">${esc(t("af.nokey"))}</div>`
      : `<div class="err-note">${esc(t("error"))}</div>`);
    return;
  }
  const st = await loadStandings(State.leagueSlug);
  v.innerHTML = `
    <div class="section"><div class="section-head"><div class="section-title">🏆 ${esc(t("sec.leagues"))}</div></div>${leagueChips(State.leagueSlug)}</div>
    ${st.sample ? `<div class="err-note">${esc(t("sample_note"))}${sampleBadge(true)}</div>` : ""}
    ${st.unavailable ? `<div class="err-note">${esc(t("error"))}</div>` : ""}
    ${st.groups.map(g => `${g.name ? `<div class="lg-group-head">${esc(g.name)}</div>` : ""}<div class="table-card" style="margin-bottom:14px">${standingsTable(g, true)}</div>`).join("")}`;
}

async function renderNews() {
  const v = view();
  v.innerHTML = `<div class="section"><div class="section-head"><div class="section-title">📰 ${esc(t("sec.news"))}</div></div>${leagueChips(State.leagueSlug)}</div><div class="loading">${esc(t("loading"))}</div>`;
  const nw = await loadNews(State.leagueSlug);
  v.innerHTML = `
    <div class="section"><div class="section-head"><div class="section-title">📰 ${esc(t("sec.news"))}${sampleBadge(nw.sample)}</div></div>${leagueChips(State.leagueSlug)}</div>
    ${nw.sample ? `<div class="err-note">${esc(t("sample_note"))}${sampleBadge(true)}</div>` : ""}
    ${nw.arts.length ? nw.arts.map(newsCard).join("") : `<div class="empty-note">${esc(t("nonews"))}</div>`}`;
}

function renderMore() {
  const v = view();
  const favs = State.favorites;
  v.innerHTML = `
    <div class="more-list">
      <div class="more-item" data-more="egypt"><span class="mi-ico">🇪🇬</span>${esc(t("more.egypt"))}</div>
      <div class="more-item" data-more="about"><span class="mi-ico">ℹ️</span>${esc(t("more.about"))}</div>
      <div class="more-item" data-more="lang"><span class="mi-ico">🌐</span>${esc(t("more.language"))}</div>
    </div>
    <div class="section">
      <div class="section-head"><div class="section-title">⭐ ${esc(t("more.favorites"))}</div></div>
      ${favs.length ? `<div class="hrow">${favs.map(f => `<div class="myteam-chip" data-unfav="${esc(f.id)}">${f.logo ? `<img src="${esc(f.logo)}" alt="" onerror="this.style.display='none'">` : ""}<span>${esc(f.name)}</span></div>`).join("")}</div>` : `<div class="empty-note">${esc(t("noteams"))}</div>`}
    </div>`;
}

function renderAbout() {
  const v = view();
  v.innerHTML = `
    <div class="detail-topbar"><button class="back-btn" data-go="more">‹</button></div>
    <div class="about-card">
      <img src="icons/wordmark.png" alt="GO7" class="about-mark">
      <div class="about-tag">${esc(t("tagline"))}</div>
      <div class="about-row"><span class="k">${esc(t("about.version"))}</span><span class="v">1.0.0</span></div>
      <div class="about-row"><span class="k">${esc(t("about.release"))}</span><span class="v">1 Dec 2026 / ١ ديسمبر ٢٠٢٦</span></div>
      <div class="about-row"><span class="k">${esc(t("about.developer"))}</span><span class="v">Mr / Ziyad Amr</span></div>
      <div class="about-row"><span class="k">${esc(t("about.data"))}</span><span class="v">${esc(t("about.dataval"))}</span></div>
      <div class="about-row"><span class="k">PWA</span><span class="v">${esc(t("about.made"))}</span></div>
    </div>`;
}

function renderEgyptSetup() {
  const v = view();
  const has = afKey();
  v.innerHTML = `
    <div class="detail-topbar"><button class="back-btn" data-go="more">‹</button></div>
    <div class="about-card">
      <img src="${EGYPT_FLAG}" alt="" style="width:64px;height:64px;object-fit:contain">
      <div class="about-name" style="font-size:20px">${esc(t("setup.title"))}</div>
      <div class="about-tag" style="text-transform:none;letter-spacing:0">${esc(t("setup.desc"))}</div>
      <div class="about-row"><span class="k">API-Football</span><span class="v"><a href="https://dashboard.api-football.com/register" target="_blank" rel="noopener" style="color:#7FB3FF">dashboard.api-football.com</a></span></div>
      <div style="display:flex;gap:8px;margin-top:14px">
        <input id="af-key-input" type="text" inputmode="latin" placeholder="API key" value="${esc(has)}" style="flex:1;background:var(--navy-2);border:1px solid var(--line);border-radius:10px;color:var(--white);padding:10px 12px;font-size:14px;min-width:0">
        <button id="af-key-save" style="background:var(--red);border:none;color:#fff;border-radius:10px;padding:10px 16px;font-weight:800;cursor:pointer">${esc(t("setup.save"))}</button>
      </div>
      ${has ? `<div class="empty-note" id="af-key-clear" style="margin-top:12px;cursor:pointer">${esc(t("setup.clear"))}</div>` : ""}
    </div>`;
  const save = $("#af-key-save");
  if (save) save.addEventListener("click", () => {
    const val = ($("#af-key-input").value || "").trim();
    if (val) { localStorage.setItem("go7-af-key", val); }
    go("home");
  });
  const clr = $("#af-key-clear");
  if (clr) clr.addEventListener("click", () => { localStorage.removeItem("go7-af-key"); renderEgyptSetup(); });
}

// ---------- match detail ----------
const STAT_KEYS = [
  ["possessionPct", "stats.possession", "%"],
  ["totalShots", "stats.shots", ""],
  ["shotsOnTarget", "stats.shotsot", ""],
  ["wonCorners", "stats.corners", ""],
  ["fouls", "stats.fouls", ""],
  ["offsides", "stats.offsides", ""],
  ["yellowCards", "stats.yellow", ""],
  ["redCards", "stats.red", ""],
  ["saves", "stats.saves", ""]
];

async function renderDetail() {
  const v = view();
  const { slug, id } = State.detail;
  v.innerHTML = `<div class="detail-topbar"><button class="back-btn" data-back="1">‹</button></div><div class="loading">${esc(t("loading"))}</div>`;
  let sum = null, afHead = null;
  if (slug.startsWith("af:")) {
    try {
      const d = await Api.afFixture(id);
      const f = (d.response || [])[0];
      if (f) afHead = normAfFixture(f);
    } catch (e) { afHead = null; }
  } else if (slug === "nt") {
    // national team events: no summary endpoint; show basic card only
    try {
      const d = await Api.egyptNT();
      const ev = (d.events || []).find(e => String(e.id) === String(id));
      if (ev) afHead = normEvent(ev, "nt");
    } catch (e) { afHead = null; }
  } else {
    try { sum = await Api.summary(slug, id); } catch (e) { sum = null; }
  }
  const head = afHead || (sum && sum.header ? normEvent(sum.header, slug) : null);
  if (!head) {
    v.innerHTML = `<div class="detail-topbar"><button class="back-btn" data-back="1">‹</button></div><div class="err-note">${esc(t("error"))}</div>`;
    return;
  }
  const dt = head.date ? new Date(head.date) : null;
  let html = `
    <div class="detail-topbar"><button class="back-btn" data-back="1">‹</button></div>
    <div class="md-head">
      <div class="md-comp">${esc(head.leagueName)}</div>
      ${head.state === "in" ? `<div style="text-align:center"><span class="md-live"><span class="live-dot" style="background:#fff"></span>${esc(t("live"))} ${esc(head.minute)}</span></div>` : ""}
      <div class="md-teams">
        <div class="md-team">${head.home.logo ? `<img src="${esc(head.home.logo)}" alt="" onerror="this.style.display='none'">` : ""}<span>${esc(head.home.name)}</span></div>
        <div class="md-score">${head.state === "pre" ? esc(dt ? dt.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" }) : "") : esc(head.home.score ?? "") + " - " + esc(head.away.score ?? "")}</div>
        <div class="md-team">${head.away.logo ? `<img src="${esc(head.away.logo)}" alt="" onerror="this.style.display='none'">` : ""}<span>${esc(head.away.name)}</span></div>
      </div>
      <div class="md-venue">${esc(head.venue)}${dt ? " · " + esc(dt.toLocaleDateString(locale(), { day: "numeric", month: "short" })) : ""}</div>
    </div>
    <div class="md-tabs">
      <button class="md-tab${State.detailTab === "summary" ? " active" : ""}" data-tab="summary">${esc(t("tab.summary"))}</button>
      <button class="md-tab${State.detailTab === "stats" ? " active" : ""}" data-tab="stats">${esc(t("tab.stats"))}</button>
      <button class="md-tab${State.detailTab === "lineups" ? " active" : ""}" data-tab="lineups">${esc(t("tab.lineups"))}</button>
      <button class="md-tab${State.detailTab === "h2h" ? " active" : ""}" data-tab="h2h">${esc(t("tab.h2h"))}</button>
    </div><div id="md-body"></div>`;
  v.innerHTML = html;
  renderDetailTab(head, sum);
}

function renderDetailTab(head, sum) {
  const body = $("#md-body");
  if (!body) return;
  document.querySelectorAll(".md-tab").forEach(b => b.classList.toggle("active", b.dataset.tab === State.detailTab));
  const tab = State.detailTab;

  if (tab === "summary") {
    const evs = head.details || [];
    const icon = d => {
      const k = ((d.type && d.type.id) || "").toLowerCase();
      if (/goal|penalty-scored/.test(k)) return "⚽";
      if (/yellow/.test(k)) return "🟨";
      if (/red/.test(k)) return "🟥";
      if (/subst/.test(k)) return "🔄";
      if (/var/.test(k)) return "📺";
      return "•";
    };
    const rows = evs.length ? evs.map(d => {
      const isAway = d.team && head.away.id && d.team.id === head.away.id;
      const who = ((d.athletesInvolved || [])[0] || {});
      return `<div class="ev-row${isAway ? " ev-side-a" : ""}"><span class="ev-min">${esc((d.clock && d.clock.displayValue) || "")}</span><span class="ev-ico">${icon(d)}</span><span class="ev-who">${esc(who.displayName || (d.type && d.type.text) || "")}</span></div>`;
    }).join("") : `<div class="empty-note">${esc(t("events.none"))}</div>`;
    body.innerHTML = `<div class="table-card">${rows}</div>`;
  }

  if (tab === "stats") {
    const teams = sum && sum.boxscore ? (sum.boxscore.teams || []) : [];
    if (teams.length < 2) { body.innerHTML = `<div class="empty-note">${esc(t("events.none"))}</div>`; return; }
    const map = tm => { const o = {}; (tm.statistics || []).forEach(s => { o[s.name] = s.displayValue != null ? s.displayValue : s.value; }); return o; };
    const H = map(teams.find(x => x.homeAway === "home") || teams[0]);
    const A = map(teams.find(x => x.homeAway === "away") || teams[1]);
    const rows = STAT_KEYS.filter(([k]) => H[k] != null || A[k] != null).map(([k, label, suf]) => {
      const hv = parseFloat(String(H[k] ?? 0)) || 0, av = parseFloat(String(A[k] ?? 0)) || 0;
      const tot = hv + av || 1;
      return `<div class="stat-row">
        <div class="stat-name">${esc(t(label))}</div>
        <div class="stat-vals"><span>${esc(H[k] ?? "0")}${suf}</span><span>${esc(A[k] ?? "0")}${suf}</span></div>
        <div class="stat-bars"><div class="bl"><div class="fill-h" style="width:${Math.round(hv / tot * 100)}%"></div></div><div class="br"><div class="fill-a" style="width:${Math.round(av / tot * 100)}%"></div></div></div>
      </div>`;
    }).join("");
    body.innerHTML = `<div class="table-card">${rows || `<div class="empty-note">${esc(t("events.none"))}</div>`}</div>`;
  }

  if (tab === "lineups") {
    const rosters = sum ? (sum.rosters || []) : [];
    const cols = ["home", "away"].map(side => {
      const r = rosters.find(x => x.homeAway === side) || {};
      const list = r.roster || [];
      const starters = list.filter(p => p.starter !== false);
      const subs = list.filter(p => p.starter === false);
      const row = p => `<div class="player-row"><span class="pnum">${esc((p.athlete && (p.athlete.jersey || "")) || "")}</span><span>${esc((p.athlete && p.athlete.displayName) || "")}</span><span class="ppos">${esc((p.position && p.position.abbreviation) || "")}</span></div>`;
      const team = side === "home" ? head.home : head.away;
      return `<div class="lineup-col"><h4>${esc(team.name)}</h4>
        ${starters.length ? `<h4>${esc(t("lineups.starters"))}</h4>` + starters.map(row).join("") : ""}
        ${subs.length ? `<h4>${esc(t("lineups.subs"))}</h4>` + subs.map(row).join("") : ""}
        ${!list.length ? `<div class="empty-note">${esc(t("lineups.none"))}</div>` : ""}
      </div>`;
    }).join("");
    body.innerHTML = `<div class="table-card"><div class="lineup-cols">${cols}</div></div>`;
  }

  if (tab === "h2h") {
    let html = "";
    const series = sum ? (sum.seasonseries || []) : [];
    const l5 = sum ? (sum.lastFiveGames || []) : [];
    if (series.length) {
      html += `<div class="section-head"><div class="section-title">${esc(t("h2h.series"))}</div></div>`;
      html += series.map(s => {
        const evs = (s.events || []).map(e => `<div class="result-row"><div class="result-team"><span class="tname">${esc(e.name || "")}</span></div><div class="result-score">${esc(e.gameResult || "")}</div></div>`);
        return evs.join("");
      }).join("");
    }
    if (l5.length) {
      html += `<div class="section-head"><div class="section-title">${esc(t("h2h.lastfive"))}</div></div>`;
      html += l5.map(g => {
        const comp = (g.competitions || [])[0] || {};
        const cs = comp.competitors || [];
        const names = cs.map(c => `${c.team ? c.team.shortDisplayName : "?"} ${c.score ?? ""}`).join(" - ");
        return `<div class="result-row"><div class="result-team"><span class="tname">${esc(names)}</span></div></div>`;
      }).join("");
    }
    body.innerHTML = html ? `<div class="table-card" style="background:none;border:none;padding:0">${html}</div>` : `<div class="empty-note">${esc(t("h2h.none"))}</div>`;
  }
}

// ---------- router ----------
async function render() {
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.screen === State.screen));
  if (State.screen === "home") return renderHome();
  if (State.screen === "matches") return renderMatches();
  if (State.screen === "leagues") return renderLeagues();
  if (State.screen === "news") return renderNews();
  if (State.screen === "more") return renderMore();
  if (State.screen === "about") return renderAbout();
  if (State.screen === "egypt-setup") return renderEgyptSetup();
  if (State.screen === "detail") return renderDetail();
}

function go(screen) {
  State.screen = screen;
  render();
  window.scrollTo(0, 0);
}

// ---------- events ----------
document.addEventListener("click", e => {
  const nav = e.target.closest(".nav-btn");
  if (nav) return go(nav.dataset.screen);
  const goEl = e.target.closest("[data-go]");
  if (goEl) return go(goEl.dataset.go);
  const more = e.target.closest("[data-more]");
  if (more) {
    if (more.dataset.more === "about") return go("about");
    if (more.dataset.more === "egypt") return go("egypt-setup");
    if (more.dataset.more === "lang") { switchLang(); return; }
  }
  const back = e.target.closest("[data-back]");
  if (back) return go("home");
  const day = e.target.closest("[data-day]");
  if (day) { State.matchesDate = addDays(State.matchesDate, parseInt(day.dataset.day, 10)); return renderMatches(); }
  const chip = e.target.closest("[data-league]");
  if (chip) { State.leagueSlug = chip.dataset.league; return render(); }
  const mc = e.target.closest("[data-match]");
  if (mc) {
    const [slug, id] = mc.dataset.match.split("|");
    State.detail = { slug, id }; State.detailTab = "summary";
    return go("detail");
  }
  const tab = e.target.closest("[data-tab]");
  if (tab) { State.detailTab = tab.dataset.tab; return renderDetail(); }
  const fav = e.target.closest("[data-fav]");
  if (fav) {
    e.stopPropagation();
    const [id, name, logo] = fav.dataset.fav.split("|");
    toggleFav({ id: String(id), name, logo });
    return render();
  }
  const un = e.target.closest("[data-unfav]");
  if (un) { State.favorites = State.favorites.filter(f => f.id !== un.dataset.unfav); saveFavs(); return render(); }
  const nc = e.target.closest("[data-link]");
  if (nc && nc.dataset.link) window.open(nc.dataset.link, "_blank", "noopener");
});

function switchLang() {
  State.lang = State.lang === "ar" ? "en" : "ar";
  localStorage.setItem("go7-lang", State.lang);
  applyLang();
  render();
}
$("#lang-toggle").addEventListener("click", switchLang);

window.addEventListener("online", () => { State.offline = false; render(); });
window.addEventListener("offline", () => { State.offline = true; render(); });

// Live refresh every 60s on screens that show scores.
setInterval(() => {
  if (["home", "matches", "detail"].includes(State.screen) && navigator.onLine) render();
}, 60000);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

// Deep links for testing and sharing: ?screen=matches|leagues|news|more|about, ?lang=ar|en, ?match=slug|id
(function boot() {
  const q = new URLSearchParams(location.search);
  if (q.get("lang") && I18N[q.get("lang")]) State.lang = q.get("lang");
  if (q.get("match")) {
    const [slug, id] = q.get("match").split("|");
    State.detail = { slug, id }; State.screen = "detail";
  } else if (q.get("screen")) {
    State.screen = q.get("screen");
  }
})();
if (!window.__GO7_NOBOOT) {
  applyLang();
  render();
}
// Splash: hide after first paint of data (or 1.6s max).
setTimeout(() => { const s = document.getElementById("splash"); if (s) s.classList.add("hide"); setTimeout(() => s && s.remove(), 700); }, 1600);
