// ════════════════════════════════════════════════
//  POP LETTERS · achievements.js
//  Succès : 38 succès calculés à partir de l'historique
//  (parties, duels, amis, Académie), annoncés en fin de partie
//  Chargé après academy.js et avant ui.js
// ════════════════════════════════════════════════

const ACH_RARE = "WKJQXYZ";

const ACH_FAMILIES = [
  { id: "decouverte", title: "Découverte" },
  { id: "score",      title: "Le score, en une partie" },
  { id: "longs",      title: "Les mots longs" },
  { id: "figures",    title: "Les figures" },
  { id: "rares",      title: "Les grosses lettres" },
  { id: "super",      title: "Le super bonus" },
  { id: "vocab",      title: "Le vocabulaire" },
  { id: "regularite", title: "La régularité" },
  { id: "social",     title: "Les amis et le Duel" },
];

// test(c) : succès obtenu ? · prog(c) : [actuel, objectif] pour les succès à paliers
const ACH_LIST = [
  // Découverte
  { id: "bapteme",  fam: "decouverte", icon: "🎈", name: "Baptême",        desc: "Jouer sa première partie",            test: c => c.games >= 1 },
  { id: "diplome",  fam: "decouverte", icon: "🎓", name: "Diplômé",        desc: "Terminer les 6 chapitres de l'Académie", test: c => c.academy },
  { id: "levetot",  fam: "decouverte", icon: "🌅", name: "Lève-tôt",       desc: "Jouer une partie entre 5 h et 7 h du matin", secret: true, test: c => c.early },
  { id: "nuit",     fam: "decouverte", icon: "🌙", name: "Oiseau de nuit", desc: "Jouer une partie entre minuit et 5 h",  secret: true, test: c => c.night },
  // Score
  ...[[200, "En jambes", "👟"], [400, "Belle partie", "👏"], [600, "Grand cru", "🍷"], [800, "Virtuose", "🎻"],
      [1000, "Millésime", "🥂"], [2000, "Grand maître", "👑"], [3000, "Titan", "🗿"], [5000, "Immortel", "🌟"]]
    .map(([n, name, icon]) => ({ id: "score" + n, fam: "score", icon, name, desc: `Marquer ${fmtN(n)} points en une partie`,
      test: c => c.best >= n, prog: c => [c.best, n] })),
  // Mots longs
  { id: "long10",   fam: "longs", icon: "📏", name: "Long cours",  desc: "Trouver un mot de 10 lettres",          test: c => c.longest >= 10 },
  { id: "long12",   fam: "longs", icon: "🕛", name: "Douze coups", desc: "Trouver un mot de 12 lettres",          test: c => c.longest >= 12 },
  { id: "long14",   fam: "longs", icon: "🦒", name: "Hors norme",  desc: "Trouver un mot de 14 lettres ou plus",  test: c => c.longest >= 14 },
  // Figures
  { id: "quarte",   fam: "figures", icon: "🃏", name: "Quarte",       desc: "Réussir sa première quarte",                 test: c => c.qa },
  { id: "quinte",   fam: "figures", icon: "🎴", name: "Quinte",       desc: "Réussir sa première quinte",                 test: c => c.q },
  { id: "flush",    fam: "figures", icon: "♠️", name: "Quinte flush", desc: "Réussir sa première quinte flush",           test: c => c.qf },
  { id: "double",   fam: "figures", icon: "✌️", name: "Doublé",       desc: "Deux quintes flush dans la même partie",     test: c => c.qf2 },
  // Grosses lettres
  { id: "coupdouble", fam: "rares", icon: "🎯", name: "Coup double",         desc: "Placer deux lettres rares dans un même mot", test: c => c.doubleRare },
  { id: "sept",       fam: "rares", icon: "💎", name: "Les sept merveilles", desc: "Avoir placé W, K, J, Q, X, Y et Z",          test: c => c.rares.size >= 7, prog: c => [c.rares.size, 7] },
  { id: "hihan",      fam: "rares", icon: "🐴", name: "Hihan !",             desc: "Jouer le mot HIHAN", secret: true,           test: c => c.hihan },
  // Super bonus
  { id: "tablerase", fam: "super", icon: "🧹", name: "Table rase",   desc: "Décrocher son premier super bonus",           test: c => c.superMax >= 1 },
  { id: "menage",    fam: "super", icon: "✨", name: "Grand ménage", desc: "Trois super bonus dans la même partie",       test: c => c.superMax >= 3 },
  // Vocabulaire
  ...[[250, "Lecteur", "📖"], [1000, "Érudit", "🧐"], [5000, "Encyclopédiste", "📚"]]
    .map(([n, name, icon]) => ({ id: "vocab" + n, fam: "vocab", icon, name, desc: `Trouver ${fmtN(n)} mots différents`,
      test: c => c.distinct >= n, prog: c => [c.distinct, n] })),
  // Régularité
  ...[[10, "Habitué", "☕"], [100, "Pilier", "🏛️"], [500, "Légende", "🏆"]]
    .map(([n, name, icon]) => ({ id: "parties" + n, fam: "regularite", icon, name, desc: `Jouer ${fmtN(n)} parties`,
      test: c => c.games >= n, prog: c => [c.games, n] })),
  { id: "rdv",     fam: "regularite", icon: "📅", name: "Rendez-vous", desc: "Jouer le POP du jour 7 jours d'affilée",  test: c => c.streak >= 7,  prog: c => [c.streak, 7] },
  { id: "rituel",  fam: "regularite", icon: "🗓️", name: "Rituel",      desc: "Jouer le POP du jour 30 jours d'affilée", test: c => c.streak >= 30, prog: c => [c.streak, 30] },
  { id: "eclair",  fam: "regularite", icon: "⚡", name: "Éclair",      desc: "Marquer 300 points au niveau Rapide",      test: c => c.fast300 },
  // Amis et Duel
  { id: "ami1",     fam: "social", icon: "🤝", name: "Premier ami",  desc: "Ajouter son premier ami",             test: c => c.friends >= 1 },
  { id: "bande",    fam: "social", icon: "👥", name: "La bande",     desc: "Compter 5 amis",                      test: c => c.friends >= 5, prog: c => [c.friends, 5] },
  { id: "sang",     fam: "social", icon: "⚔️", name: "Premier sang", desc: "Gagner son premier duel",             test: c => c.wins >= 1 },
  { id: "duelliste",fam: "social", icon: "🤺", name: "Duelliste",    desc: "Gagner 10 duels",                     test: c => c.wins >= 10, prog: c => [c.wins, 10] },
  { id: "revanche", fam: "social", icon: "🔁", name: "La revanche",  desc: "Battre un ami qui t'avait battu",     test: c => c.revenge },
];

function fmtN(n) { return n >= 1000 ? n.toLocaleString("fr-FR").replace(/\u202F|\s/g, "\u00A0") : String(n); }

// ── CALCUL À PARTIR DES DONNÉES ──
async function achContext() {
  const games = await getAllGames();
  const c = {
    games: games.length, best: 0, longest: 0, qa: false, q: false, qf: false, qf2: false,
    rares: new Set(), doubleRare: false, hihan: false, superMax: 0, distinct: 0,
    streak: 0, fast300: false, early: false, night: false,
    academy: typeof acaProgress === "function" && acaProgress().includes(6),
    friends: 0, wins: 0, revenge: false,
  };
  const seen = new Set();
  const dailyDays = new Set();
  for (const g of games) {
    const words = Array.isArray(g.words) ? g.words : [];
    c.best = Math.max(c.best, g.score || 0);
    if (g.level === "Fast" && (g.score || 0) >= 300 && !g.is_daily) c.fast300 = true;
    c.superMax = Math.max(c.superMax, g.super_bonus || 0);
    const d = new Date(g.created_at), h = d.getHours();
    if (h >= 5 && h < 7) c.early = true;
    if (h < 5) c.night = true;
    if (g.is_daily) dailyDays.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    const b = calcBonus(words);
    if (b.qa) c.qa = true;
    if (b.q) c.q = true;
    if (b.qf) c.qf = true;
    if (b.qf >= 2) c.qf2 = true;
    for (const w of words) {
      seen.add(w);
      c.longest = Math.max(c.longest, w.length);
      if (w === "HIHAN") c.hihan = true;
      let n = 0;
      for (const l of ACH_RARE) if (w.includes(l)) { c.rares.add(l); n++; }
      if (n >= 2) c.doubleRare = true;
    }
  }
  c.distinct = seen.size;
  // Plus longue série de jours consécutifs au POP du jour
  const days = [...dailyDays].map(k => { const [y, m, dd] = k.split("-").map(Number); return new Date(y, m, dd).getTime(); }).sort((a, b) => a - b);
  let run = 0, prev = null;
  for (const t of days) {
    run = prev !== null && Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1;
    c.streak = Math.max(c.streak, run);
    prev = t;
  }
  // Amis et duels (sans bloquer les succès si une table n'est pas joignable)
  try { c.friends = (await getFriends()).length; } catch (e) {}
  try {
    const duels = (await loadMyDuels()).filter(d => duelOutcome(d))
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    const lostTo = new Set();
    for (const d of duels) {
      const o = duelOutcome(d), opp = duelSide(d).oppId;
      if (o === "win") { c.wins++; if (lostTo.has(opp)) c.revenge = true; }
      if (o === "lose") lostTo.add(opp);
    }
  } catch (e) {}
  return c;
}

// ── SUCCÈS DÉJÀ VUS (par joueur, sur l'appareil) ──
function achSeenKey() { return "pl_ach_seen:" + (currentUser?.id || ""); }
function achSeen() { try { return JSON.parse(localStorage.getItem(achSeenKey()) || "null"); } catch (e) { return null; } }
function achSaveSeen(ids) { try { localStorage.setItem(achSeenKey(), JSON.stringify(ids)); } catch (e) {} }

let achLastNew = new Set();

// Vérifie les nouveaux succès et les annonce (fin de partie, connexion)
async function checkAchievements() {
  if (!currentUser) return;
  try {
    const c = await achContext();
    const got = ACH_LIST.filter(a => a.test(c)).map(a => a.id);
    const seen = achSeen();
    if (seen === null) {
      // Première fois : les succès gagnés grâce aux anciennes parties
      achSaveSeen(got);
      achLastNew = new Set(got);
      if (got.length) showToast(`🏆 ${got.length} succès débloqué${got.length > 1 ? "s" : ""} grâce à tes parties !`);
      return;
    }
    const fresh = got.filter(id => !seen.includes(id));
    if (!fresh.length) return;
    achSaveSeen([...seen, ...fresh]);
    fresh.forEach(id => achLastNew.add(id));
    const first = ACH_LIST.find(a => a.id === fresh[0]);
    showToast(fresh.length === 1 ? `🏆 Succès débloqué : ${first.name}` : `🏆 ${fresh.length} nouveaux succès ! À découvrir dans le menu •••`);
  } catch (e) { /* les succès ne doivent jamais gêner le jeu */ }
}

// ── PAGE DES SUCCÈS ──
async function renderAchievements() {
  const box = document.getElementById("achievements-content");
  if (!currentUser) {
    box.innerHTML = `<div class="soon-box"><div class="soon-emoji">🏆</div><p>Connecte-toi pour suivre tes succès :<br>ils se calculent à partir de tes parties.</p></div>`;
    return;
  }
  box.innerHTML = `<div class="ach-loading">Calcul de tes succès…</div>`;
  let c;
  try { c = await achContext(); } catch (e) { box.innerHTML = `<div class="ach-loading">Impossible de charger tes succès pour le moment.</div>`; return; }
  const got = new Set(ACH_LIST.filter(a => a.test(c)).map(a => a.id));
  const seen = achSeen() || [];
  achSaveSeen([...new Set([...seen, ...got])]);
  const pct = Math.round(got.size / ACH_LIST.length * 100);
  box.innerHTML = `
    <div class="ach-head">
      <div class="ach-count"><strong>${got.size}</strong> / ${ACH_LIST.length}</div>
      <div class="ach-count-lbl">succès débloqués</div>
    </div>
    <div class="aca-progress"><div class="aca-progress-bar" style="width:${pct}%"></div></div>
    ${ACH_FAMILIES.map(f => `
      <div class="ach-fam">${f.title}</div>
      <div class="ach-grid">${ACH_LIST.filter(a => a.fam === f.id).map(a => achCard(a, c, got.has(a.id))).join("")}</div>`).join("")}`;
  achLastNew = new Set();
}

function achCard(a, c, ok) {
  if (!ok && a.secret) {
    return `<div class="ach-card off secret"><div class="ach-icon">❔</div><div class="ach-name">Succès secret</div><div class="ach-desc">À toi de le découvrir…</div></div>`;
  }
  let prog = "";
  if (!ok && a.prog) {
    const [cur, max] = a.prog(c);
    const p = Math.min(100, Math.round(cur / max * 100));
    prog = `<div class="ach-bar"><div style="width:${p}%"></div></div><div class="ach-prog">${fmtN(Math.min(cur, max))} / ${fmtN(max)}</div>`;
  }
  const isNew = ok && achLastNew.has(a.id);
  return `<div class="ach-card${ok ? " on" : " off"}">
    ${isNew ? `<span class="ach-new">Nouveau</span>` : ""}
    <div class="ach-icon">${a.icon}</div>
    <div class="ach-name">${acaTypo(a.name)}</div>
    <div class="ach-desc">${acaTypo(a.desc)}</div>${prog}</div>`;
}

// Au premier affichage du profil connecté : succès déjà gagnés grâce aux anciennes parties
let achBooted = false;
if (typeof updateProfileUI === "function") {
  const _updProfAch = updateProfileUI;
  updateProfileUI = function (...args) {
    const r = _updProfAch.apply(this, args);
    if (currentUser && !achBooted) { achBooted = true; setTimeout(checkAchievements, 3000); }
    return r;
  };
}
