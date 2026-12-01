// Bundled sample data, used only when live data cannot be loaded. Clearly flagged in the UI.
const SAMPLE = {
  matches: [
    { id: "s1", slug: "eng.1", leagueName: "Premier League", state: "in", minute: "78'", statusShort: "78'",
      date: new Date().toISOString(),
      home: { id: "1", name: "Man City", full: "Manchester City", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/382.png", score: "2", winner: false },
      away: { id: "2", name: "Liverpool", full: "Liverpool", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/364.png", score: "1", winner: false },
      homeGoals: [{ min: "12'", who: "E. Haaland" }, { min: "56'", who: "P. Foden" }],
      awayGoals: [{ min: "34'", who: "M. Salah" }], venue: "Etihad Stadium", details: [] },
    { id: "s2", slug: "esp.1", leagueName: "La Liga", state: "in", minute: "62'", statusShort: "62'",
      date: new Date().toISOString(),
      home: { id: "3", name: "Real Madrid", full: "Real Madrid", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/86.png", score: "1", winner: false },
      away: { id: "4", name: "Barcelona", full: "Barcelona", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/83.png", score: "0", winner: false },
      homeGoals: [{ min: "28'", who: "J. Bellingham" }], awayGoals: [], venue: "Santiago Bernabéu", details: [] },
    { id: "s3", slug: "ita.1", leagueName: "Serie A", state: "in", minute: "45+2'", statusShort: "45+2'",
      date: new Date().toISOString(),
      home: { id: "5", name: "Inter", full: "Inter Milan", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/110.png", score: "1", winner: false },
      away: { id: "6", name: "AC Milan", full: "AC Milan", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/103.png", score: "1", winner: false },
      homeGoals: [{ min: "18'", who: "M. Thuram" }], awayGoals: [{ min: "41'", who: "C. Pulisic" }], venue: "San Siro", details: [] },
    { id: "s4", slug: "eng.1", leagueName: "Premier League", state: "pre", minute: "", statusShort: "Scheduled",
      date: new Date(Date.now() + 3 * 3600e3).toISOString(),
      home: { id: "7", name: "Arsenal", full: "Arsenal", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/359.png", score: null, winner: false },
      away: { id: "8", name: "Chelsea", full: "Chelsea", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/363.png", score: null, winner: false },
      homeGoals: [], awayGoals: [], venue: "Emirates Stadium", details: [] },
    { id: "s5", slug: "ger.1", leagueName: "Bundesliga", state: "pre", minute: "", statusShort: "Scheduled",
      date: new Date(Date.now() + 5 * 3600e3).toISOString(),
      home: { id: "9", name: "Bayern", full: "Bayern Munich", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/132.png", score: null, winner: false },
      away: { id: "10", name: "Dortmund", full: "Borussia Dortmund", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/124.png", score: null, winner: false },
      homeGoals: [], awayGoals: [], venue: "Allianz Arena", details: [] },
    { id: "s6", slug: "eng.1", leagueName: "Premier League", state: "post", minute: "", statusShort: "FT", completed: true,
      date: new Date(Date.now() - 26 * 3600e3).toISOString(),
      home: { id: "11", name: "Man Utd", full: "Manchester United", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/360.png", score: "0", winner: false },
      away: { id: "12", name: "Newcastle", full: "Newcastle United", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/361.png", score: "3", winner: true },
      homeGoals: [], awayGoals: [], venue: "Old Trafford", details: [] },
    { id: "s7", slug: "fra.1", leagueName: "Ligue 1", state: "post", minute: "", statusShort: "FT", completed: true,
      date: new Date(Date.now() - 30 * 3600e3).toISOString(),
      home: { id: "13", name: "PSG", full: "Paris Saint-Germain", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/160.png", score: "4", winner: true },
      away: { id: "14", name: "Lyon", full: "Lyon", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/167.png", score: "1", winner: false },
      homeGoals: [], awayGoals: [], venue: "Parc des Princes", details: [] }
  ],
  standings: {
    entries: [
      { pos: 1, team: "Man City", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/382.png", p: 32, w: 23, d: 4, l: 5, gd: 44, pts: 73 },
      { pos: 2, team: "Arsenal", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/359.png", p: 32, w: 22, d: 5, l: 5, gd: 40, pts: 71 },
      { pos: 3, team: "Liverpool", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/364.png", p: 32, w: 22, d: 5, l: 5, gd: 28, pts: 71 },
      { pos: 4, team: "Aston Villa", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/362.png", p: 32, w: 18, d: 6, l: 8, gd: 17, pts: 60 },
      { pos: 5, team: "Tottenham", logo: "https://a.espncdn.com/i/teamlogos/soccer/500/367.png", p: 32, w: 18, d: 6, l: 8, gd: 16, pts: 60 }
    ]
  },
  news: [
    { headline: "Title race heats up as the top three drop points", description: "A dramatic weekend leaves the league wide open.", published: new Date(Date.now() - 2 * 3600e3).toISOString(), image: "", link: "" },
    { headline: "Champions League quarter-final draw: the key ties", description: "Europe's elite learn their fate.", published: new Date(Date.now() - 4 * 3600e3).toISOString(), image: "", link: "" },
    { headline: "January transfer window: the big moves to watch", description: "Clubs prepare for a busy month.", published: new Date(Date.now() - 6 * 3600e3).toISOString(), image: "", link: "" }
  ]
};
