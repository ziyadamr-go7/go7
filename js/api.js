// GO7 data layer.
// Live data sources:
//  - ESPN public soccer endpoints (no key, CORS open): top European leagues,
//    UEFA + CAF competitions, and the Egypt national team schedule.
//  - API-Football free plan (user's own key, stored on device): Egyptian
//    Premier League fixtures and standings. Without a key the app shows an
//    honest setup note instead of fake data.
// On any failure the caller falls back to bundled sample data (flagged as sample).
const LEAGUES = [
  { slug: "af:233", src: "af", afId: 233, code: "EGY", nameEn: "Egyptian Premier League", nameAr: "الدوري المصري الممتاز", logo: "https://r2.thesportsdb.com/images/media/league/badge/v0iz601786057987.png" },
  { slug: "eng.1", code: "PL",  nameEn: "Premier League", nameAr: "الدوري الإنجليزي", logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/23.png" },
  { slug: "esp.1", code: "LAL", nameEn: "La Liga",        nameAr: "الدوري الإسباني",  logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/15.png" },
  { slug: "ita.1", code: "SA",  nameEn: "Serie A",        nameAr: "الدوري الإيطالي",   logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/12.png" },
  { slug: "ger.1", code: "BL",  nameEn: "Bundesliga",     nameAr: "الدوري الألماني",   logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/10.png" },
  { slug: "fra.1", code: "L1",  nameEn: "Ligue 1",        nameAr: "الدوري الفرنسي",    logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/9.png" },
  { slug: "uefa.champions", code: "UCL", nameEn: "Champions League", nameAr: "دوري أبطال أوروبا", logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/2.png" },
  { slug: "uefa.europa",    code: "UEL", nameEn: "Europa League",    nameAr: "الدوري الأوروبي", logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/2310.png" },
  { slug: "caf.champions", code: "CAFCL", nameEn: "CAF Champions League", nameAr: "دوري أبطال أفريقيا", logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/2391.png" },
  { slug: "caf.confed", code: "CAFCC", nameEn: "CAF Confederation Cup", nameAr: "كأس الكونفدرالية الأفريقية", logo: "" },
  { slug: "caf.nations", code: "AFCON", nameEn: "Africa Cup of Nations", nameAr: "كأس أمم أفريقيا", logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/76.png" },
  { slug: "fifa.worldq.caf", code: "WCQ", nameEn: "World Cup Qualifying (CAF)", nameAr: "تصفيات كأس العالم - أفريقيا", logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/63.png" },
  { slug: "fifa.friendly", code: "FR", nameEn: "International Friendlies", nameAr: "مباريات ودية دولية", logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/53.png" }
];
const ESPN_SITE = "https://site.api.espn.com/apis/site/v2/sports/soccer/";
const ESPN_WEB  = "https://site.web.api.espn.com/apis/v2/sports/soccer/";
const AF_BASE = "https://v3.football.api-sports.io/";
const EGYPT_NT_ID = 2620; // ESPN team id for the Egypt national team
const EGYPT_FLAG = "https://a.espncdn.com/i/teamlogos/countries/500/egy.png";

function afKey() { return (localStorage.getItem("go7-af-key") || "").trim(); }

async function fetchJson(url, headers) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: headers || {} });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

// Small localStorage cache so the 100 req/day free API-Football plan is not burned.
async function cachedJson(cacheKey, ttlMs, loader) {
  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw) {
      const c = JSON.parse(raw);
      if (Date.now() - c.at < ttlMs && c.data) return c.data;
    }
  } catch (e) {}
  const data = await loader();
  try { localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), data })); } catch (e) {}
  return data;
}

const Api = {
  scoreboard(slug, yyyymmdd) {
    const q = yyyymmdd ? "?dates=" + yyyymmdd : "";
    return fetchJson(ESPN_SITE + slug + "/scoreboard" + q);
  },
  standings(slug) {
    return fetchJson(ESPN_WEB + slug + "/standings");
  },
  summary(slug, eventId) {
    return fetchJson(ESPN_SITE + slug + "/summary?event=" + eventId);
  },
  news(slug) {
    return fetchJson(ESPN_SITE + slug + "/news");
  },
  egyptNT() {
    return cachedJson("go7-egypt-nt", 30 * 60e3, () =>
      fetchJson(ESPN_SITE + "all/teams/" + EGYPT_NT_ID + "/schedule"));
  },
  afFixtures(dateKey) {
    return cachedJson("go7-af-fix-" + dateKey, 30 * 60e3, () =>
      fetchJson(AF_BASE + "fixtures?league=233&season=2026&date=" + dateKey.slice(0, 4) + "-" + dateKey.slice(4, 6) + "-" + dateKey.slice(6, 8),
        { "x-apisports-key": afKey() }));
  },
  afStandings() {
    return cachedJson("go7-af-stand", 60 * 60e3, () =>
      fetchJson(AF_BASE + "standings?league=233&season=2026", { "x-apisports-key": afKey() }));
  },
  afFixture(id) {
    return cachedJson("go7-af-one-" + id, 30 * 60e3, () =>
      fetchJson(AF_BASE + "fixtures?id=" + id, { "x-apisports-key": afKey() }));
  }
};

function leagueName(l, lang) { return lang === "ar" ? l.nameAr : l.nameEn; }

// Normalize one ESPN event into our internal match shape.
function normEvent(e, slug) {
  const c = (e.competitions || [])[0] || {};
  const comps = c.competitors || [];
  const home = comps.find(x => x.homeAway === "home") || comps[0] || {};
  const away = comps.find(x => x.homeAway === "away") || comps[1] || {};
  const st = (e.status && e.status.type) || (c.status && c.status.type) || {};
  const state = st.state || "pre"; // pre | in | post
  const scoreOf = s => {
    if (s == null || s === "") return null;
    if (typeof s === "object") return s.displayValue != null ? String(s.displayValue) : String(s.value);
    return String(s);
  };
  const team = t => ({
    id: (t.team && t.team.id) || "",
    name: (t.team && (t.team.shortDisplayName || t.team.displayName)) || "?",
    full: (t.team && t.team.displayName) || "?",
    logo: (t.team && t.team.logo) || "",
    score: scoreOf(t.score),
    winner: !!t.winner,
    form: t.form || ""
  });
  const goals = (c.details || []).filter(d => /goal|penalty-scored/i.test((d.type && d.type.id) || ""));
  const evName = d => {
    const a = (d.athletesInvolved || [])[0];
    return a ? (a.shortName || a.displayName) : "";
  };
  return {
    id: e.id, slug,
    name: e.name || "",
    leagueName: (e.league && e.league.name) || "",
    date: e.date || c.date,
    state,
    minute: (e.status && e.status.displayClock) || (c.status && c.status.displayClock) || "",
    statusShort: st.shortDetail || "",
    statusDetail: st.detail || "",
    completed: !!st.completed,
    home: team(home), away: team(away),
    homeGoals: goals.filter(g => g.team && home.team && g.team.id === home.team.id).map(g => ({ min: (g.clock && g.clock.displayValue) || "", who: evName(g) })),
    awayGoals: goals.filter(g => g.team && away.team && g.team.id === away.team.id).map(g => ({ min: (g.clock && g.clock.displayValue) || "", who: evName(g) })),
    venue: (c.venue && c.venue.fullName) || "",
    details: c.details || []
  };
}

// Normalize one API-Football fixture into the same shape.
function normAfFixture(f) {
  const short = (f.fixture && f.fixture.status && f.fixture.status.short) || "NS";
  const state = ["NS", "TBD", "PST", "CANC", "ABD", "AWD", "WO"].includes(short) ? "pre"
    : ["FT", "AET", "PEN"].includes(short) ? "post" : "in";
  const el = f.fixture && f.fixture.status && f.fixture.status.elapsed;
  const team = t => ({
    id: String((t && t.id) || ""), name: (t && t.name) || "?", full: (t && t.name) || "?",
    logo: (t && t.logo) || "", score: (f.goals && (t === f.teams.home ? f.goals.home : f.goals.away)) != null && state !== "pre"
      ? String(t === f.teams.home ? f.goals.home : f.goals.away) : null,
    winner: !!(t && t.winner), form: ""
  });
  const goalsOf = side => (f.events || [])
    .filter(ev => ev.type === "Goal" && ev.team && String(ev.team.id) === String((side === "home" ? f.teams.home : f.teams.away).id))
    .map(ev => ({ min: (ev.time && ev.time.elapsed ? ev.time.elapsed + "'" : ""), who: (ev.player && ev.player.name) || "" }));
  return {
    id: String(f.fixture && f.fixture.id), slug: "af:233",
    name: (f.teams.home.name || "") + " vs " + (f.teams.away.name || ""),
    leagueName: (f.league && f.league.name) || "Egyptian Premier League",
    date: f.fixture && f.fixture.date,
    state,
    minute: state === "in" && el ? el + "'" : "",
    statusShort: short === "NS" ? "Scheduled" : short,
    statusDetail: "",
    completed: state === "post",
    home: team(f.teams.home), away: team(f.teams.away),
    homeGoals: goalsOf("home"), awayGoals: goalsOf("away"),
    venue: (f.fixture && f.fixture.venue && f.fixture.venue.name) || "",
    details: (f.events || []).map(ev => ({
      type: { id: ev.type === "Goal" ? "goal" : ev.type === "Card" ? (ev.detail || "").toLowerCase().replace(" card", "-card") : ev.type === "subst" ? "substitution" : (ev.type || "").toLowerCase() },
      clock: { displayValue: ev.time && ev.time.elapsed ? ev.time.elapsed + "'" : "" },
      team: { id: String(ev.team && ev.team.id) },
      athletesInvolved: [{ displayName: (ev.player && ev.player.name) || "" }]
    }))
  };
}

function fmtDateKey(d) {
  const p = n => String(n).padStart(2, "0");
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
}
