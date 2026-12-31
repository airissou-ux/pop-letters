// ── AUTH ──
let authMode = "login";
let selectedEmoji = "🎯";
let editEmojiSelected = null;
let pseudoCheckTimer = null;
let editPseudoTimer  = null;

const EMOJI_CATEGORIES = {
  "Animaux":["🐶","🐱","🐰","🦊","🐻","🐼","🐨","🐯","🦁","🐮","🐷","🐸","🐵","🐧","🦆","🦅","🦉","🐺","🐴","🦄","🐝","🦋","🐌","🐢","🐍","🐙","🐠","🐟","🐬","🐳","🦈","🐆","🐅","🦒","🐘","🐕","🐈","🐇","🦔"],
  "Visages":["😀","😎","🥳","🤩","😍","🥰","🙂","🤗","🤔","😏","😎","🤓","🧐","😈","👿","💀","👻","👽","🤖","💩","🎃"],
  "Sports":["⚽","🏀","🎾","🎱","🥊","🥋","🎯","🎮","🕹","🎲","🎨","🎤","🎸","🎵","🎶","🏆","🥇"],
  "Nature":["🌸","🌺","🌻","🌹","🍀","🌿","🌵","🌲","🌴","🌊","🌈","❄","🔥","⚡","🌙","⭐","🌟","💫","✨","☄","🌞","🪐"],
  "Objets":["💎","👑","🏆","🎯","💡","🔑","💰","💻","📱","🎁","🎀","🧸","❤","🧡","💛","💚","💙","💜","🖤","🤍","💯"],
};
const EMOJI_LIST = Object.values(EMOJI_CATEGORIES).flat();

function switchAuthTab(mode) {
  authMode = mode;
  document.querySelectorAll(".auth-tab").forEach(t => t.classList.remove("active"));
  document.getElementById("tab-" + mode).classList.add("active");
  const sf = document.getElementById("signup-fields");
  if (sf) sf.style.display = mode === "signup" ? "block" : "none";
  if (mode === "signup") buildAuthEmojiPicker();
  document.getElementById("auth-submit-btn").textContent = mode === "login" ? "SE CONNECTER" : "CRÉER MON COMPTE";
  hideAuthError();
}
function showAuthError(msg) { const e=document.getElementById("auth-error"); e.textContent=msg; e.classList.add("show"); }
function hideAuthError() { document.getElementById("auth-error").classList.remove("show"); }

function selectEmoji(e) {
  selectedEmoji = e;
  document.querySelectorAll("#emoji-pick .emoji-opt").forEach(el => el.classList.toggle("sel", el.dataset.emoji===e));
  const h=document.getElementById("emoji-selected-hint"); if(h) h.textContent="Emoji choisi : "+e;
}
function buildAuthEmojiPicker() {
  const p=document.getElementById("emoji-pick"); if(!p||p.dataset.built) return; p.dataset.built="1";
  p.innerHTML=Object.entries(EMOJI_CATEGORIES).map(([cat,emojis])=>
    `<div class="emoji-cat-title">${cat}</div><div class="emoji-cat-grid">${emojis.map(e=>
      `<div class="emoji-opt${e===selectedEmoji?" sel":""}" data-emoji="${e}" onclick="selectEmoji('${e}')">${e}</div>`
    ).join("")}</div>`).join("");
}

// Caractères refusés dans un pseudo (mêmes règles que dans la base)
const PSEUDO_INTERDIT = /[<>"'`&\\]/;

async function handleAuth() {
  const email    = (document.getElementById("input-email")?.value||"").trim();
  const password = document.getElementById("input-password")?.value||"";
  const pseudo   = (document.getElementById("input-pseudo")?.value||"").trim();
  hideAuthError();
  if (!email||!password) { showAuthError("Email et mot de passe requis."); return; }
  const btn=document.getElementById("auth-submit-btn");
  btn.textContent="…"; btn.disabled=true;
  try {
    if (authMode==="signup") {
      if (pseudo.length<3) { showAuthError("Pseudo requis (3 caractères min.)"); return; }
      if (pseudo.length>30) { showAuthError("Pseudo trop long (30 caractères max.)"); return; }
      if (PSEUDO_INTERDIT.test(pseudo)) { showAuthError("Le pseudo ne peut pas contenir < > \" ' ` & ou \\"); return; }
      const {data:ex} = await sb.from("profiles").select("id").eq("pseudo",pseudo).maybeSingle();
      if (ex) { showAuthError("Ce pseudo est déjà pris."); return; }
      const {data:sd, error:se} = await sb.auth.signUp({email,password});
      if (se) throw se;
      currentUser = sd.user;
      if (!currentUser) throw new Error("Compte non créé. Réessaie.");
      // Créer le profil
      const {data:pd, error:pe} = await sb.from("profiles").upsert(
        {id:currentUser.id, pseudo, emoji:selectedEmoji||"🎯", best_score:0, total_games:0},
        {onConflict:"id"}
      ).select().maybeSingle();
      if (pe) throw new Error("Profil non créé: " + pe.message);
      userProfile = pd || {id:currentUser.id, pseudo, emoji:selectedEmoji||"🎯"};
    } else {
      const {data:ld, error:le} = await sb.auth.signInWithPassword({email,password});
      if (le) throw le;
      currentUser = ld.user;
      await loadUserProfile();
    }
    updateProfileUI();
    buildSplash();
    showScreen("splash");
  } catch(err) {
    const m=err.message||"";
    showAuthError(
      m.includes("Invalid")||m.includes("credentials") ? "Email ou mot de passe incorrect." :
      m.includes("already registered") ? "Email déjà utilisé." :
      m.includes("Password") ? "Mot de passe trop court (6 car. min.)." : m
    );
  } finally {
    btn.textContent=authMode==="login"?"SE CONNECTER":"CRÉER MON COMPTE";
    btn.disabled=false;
  }
}

async function handleLogout() {
  await sb.auth.signOut();
  currentUser=null; userProfile=null; allGamesCache=null;
  updateProfileUI();
  document.querySelectorAll(".modal-overlay").forEach(el=>el.classList.add("hidden"));
  showScreen("auth");
}

function skipAuth() { buildSplash(); showScreen("splash"); }

async function loadUserProfile() {
  if (!currentUser) return;
  const {data,error} = await sb.from("profiles").select("*").eq("id",currentUser.id).maybeSingle();
  if (error) { console.error("loadUserProfile:",error.message); return; }
  if (data) {
    userProfile = data;
  } else {
    const blank = {id:currentUser.id, emoji:"🎯", best_score:0, total_games:0};
    await sb.from("profiles").upsert(blank,{onConflict:"id"});
    userProfile = blank;
  }
}

function updateProfileUI() {
  const emoji  = userProfile?.emoji  || "👤";
  const pseudo = userProfile?.pseudo || null;
  const label  = pseudo ? (pseudo.length>8?pseudo.slice(0,8)+"…":pseudo) : "Profil";
  [["nav-profile-emoji-splash","nav-profile-pseudo-splash"],
   ["nav-profile-emoji-game",  "nav-profile-pseudo-game"],
   ["nav-profile-emoji-go",    "nav-profile-pseudo-go"]
  ].forEach(([eid,pid])=>{
    const e=document.getElementById(eid); if(e) e.textContent=emoji;
    const p=document.getElementById(pid); if(p) p.textContent=label;
  });
}

// ── MODALS ──
function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
  if (id==="modal-profile") renderProfileModal();
  if (id==="modal-stats")   renderStatsModal();
  if (id==="modal-history") renderHistoryModal();
}
function closeModal(id) { document.getElementById(id).classList.add("hidden"); }

// ── PROFIL ──
const GUEST_BOX = (msg, modal) => `<div class="guest-box"><p>${msg}</p>
  <button class="auth-btn" style="font-size:14px;padding:11px;" onclick="closeModal('${modal}');closeModal('modal-more');showScreen('auth')">Se connecter</button></div>`;

async function renderProfileModal() {
  const body = document.getElementById("profile-body");
  const guest = document.getElementById("profile-guest");
  if (!currentUser) {
    document.getElementById("profile-hero-emoji").textContent="👤";
    document.getElementById("profile-hero-pseudo").textContent="Non connecté";
    document.getElementById("profile-hero-email").textContent="";
    body.style.display="none";
    guest.innerHTML = GUEST_BOX("Crée un compte pour garder tes scores, tes statistiques et défier tes amis.", "modal-profile");
    return;
  }
  body.style.display=""; guest.innerHTML="";

  // Recharger profil frais
  await loadUserProfile();
  updateProfileUI();

  document.getElementById("profile-hero-emoji").textContent  = userProfile?.emoji  || "🎯";
  document.getElementById("profile-hero-pseudo").textContent = userProfile?.pseudo || "✏️ Choisir un pseudo";
  document.getElementById("profile-hero-email").textContent  = currentUser.email || "";

  // Préparer edit emoji
  const ep=document.getElementById("edit-emoji-pick");
  if(ep) {
    ep.innerHTML='<div class="emoji-picker">'+Object.entries(EMOJI_CATEGORIES).map(([cat,emojis])=>
      `<div class="emoji-cat-title">${cat}</div><div class="emoji-cat-grid">${emojis.map(e=>
        `<div class="emoji-opt${e===userProfile?.emoji?" sel":""}" data-emoji="${e}" onclick="selectEditEmoji('${e}')">${e}</div>`
      ).join("")}</div>`).join("")+'</div>';
    editEmojiSelected=userProfile?.emoji||"🎯";
  }
}

// ── PARTIES DU JOUEUR (mémorisées le temps de la session) ──
let allGamesCache = null;
async function getAllGames() {
  if (!allGamesCache) allGamesCache = await fetchAllGames();
  return allGamesCache;
}

// ── MODAL STATISTIQUES ──
async function renderStatsModal() {
  const sg=document.getElementById("stats-grid");
  const pc=document.getElementById("progress-chart");
  const sec=document.getElementById("stats-sections");
  if (!currentUser) {
    sg.innerHTML = `<div style="grid-column:1/-1">${GUEST_BOX("Connecte-toi pour suivre tes statistiques.", "modal-stats")}</div>`;
    sec.style.display="none"; return;
  }
  sec.style.display="";
  sg.innerHTML='<div style="grid-column:1/-1;text-align:center;color:var(--dim);font-size:13px;padding:16px;">Chargement des statistiques…</div>';
  pc.innerHTML="";
  let all;
  try { all = await getAllGames(); }
  catch(e) { sg.innerHTML='<div style="grid-column:1/-1;text-align:center;color:var(--dim);font-size:13px;padding:16px;">Statistiques indisponibles pour le moment.</div>'; return; }
  const st = computeStats(all);
  profileWordStats = st;
  profileGames = all;
  progressMode = "all"; progressPoint = null;
  renderProgress();
  const fmt = n => n.toLocaleString("fr-FR");
  sg.innerHTML=`
    <div class="stat-card"><div class="stat-val">${fmt(st.total)}</div><div class="stat-lbl">Parties</div></div>
    <div class="stat-card"><div class="stat-val">${fmt(st.best)}</div><div class="stat-lbl">Meilleur score</div></div>
    <div class="stat-card"><div class="stat-val">${fmt(st.avg)}</div><div class="stat-lbl">Score moyen</div></div>
    <button class="stat-card stat-link" onclick="openWordsModal()"><div class="stat-val">${fmt(st.words)}</div><div class="stat-lbl">Mots trouvés</div><div class="stat-more">voir →</div></button>
    <div class="stat-card"><div class="stat-val">${fmt(st.distinct)}</div><div class="stat-lbl">Mots différents</div></div>
    <div class="stat-card"><div class="stat-val">${st.avgWords.toLocaleString("fr-FR",{maximumFractionDigits:1})}</div><div class="stat-lbl">Mots par partie</div></div>
    <div class="stat-card stat-wide"><div class="stat-val stat-word" style="font-size:${st.longest.length>16?14:st.longest.length>12?17:22}px">${esc(st.longest)||"—"}</div><div class="stat-lbl">Mot le plus long${st.longest?` · ${st.longest.length} lettres`:""}</div></div>
    <div class="stat-card"><div class="stat-val">${fmt(st.days)}</div><div class="stat-lbl">Jours de jeu</div></div>
    <div class="stat-card"><div class="stat-val">${fmt(st.streak)}</div><div class="stat-lbl">Record de jours d'affilée</div></div>
    <div class="stat-card"><div class="stat-val">${fmt(st.dailyCount)}</div><div class="stat-lbl">POP du jour joués</div></div>
    <div class="stat-card"><div class="stat-val">${fmt(st.dailyBest)}</div><div class="stat-lbl">Meilleur POP du jour</div></div>`;
}

// ── MODAL HISTORIQUE ──
let historyTab = "best";
function setHistoryTab(t) { historyTab = t; renderHistoryModal(); }
async function renderHistoryModal() {
  const hl=document.getElementById("history-list");
  const tabs=document.getElementById("history-tabs");
  if (!currentUser) { tabs.innerHTML=""; hl.innerHTML=GUEST_BOX("Connecte-toi pour retrouver tes parties.", "modal-history"); return; }
  tabs.innerHTML = [["best","Meilleures"],["recent","Récentes"]].map(([k,l]) =>
    `<button class="pg-chip${historyTab===k?" active":""}" onclick="setHistoryTab('${k}')">${l}</button>`).join("");
  hl.innerHTML='<div style="text-align:center;color:var(--dim);font-size:13px;padding:16px;">Chargement…</div>';
  let all;
  try { all = await getAllGames(); }
  catch(e) { hl.innerHTML='<div style="text-align:center;color:var(--dim);font-size:13px;padding:16px;">Historique indisponible pour le moment.</div>'; return; }
  const games = historyTab === "best"
    ? all.slice().sort((a,b)=>b.score-a.score).slice(0,20)
    : all.slice().sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,20);
  if (!games.length) { hl.innerHTML='<div style="text-align:center;color:var(--dim);font-size:13px;padding:16px;">Aucune partie</div>'; return; }
  const legacyIcons={"Moon":"🌙","Star":"⭐","Comet":"☄️","Nova":"🌟","Supernova":"💫","Insane":"🐦‍🔥"};
  hl.innerHTML=games.map((g,i)=>{
    const icon=g.is_daily ? POP_MINI : (DIFFICULTY.find(d=>d.label===g.level)?.icon||legacyIcons[g.level]||"🎮");
    const date=new Date(g.created_at).toLocaleDateString("fr-FR",{day:"numeric",month:"short"});
    gameDetailStore["game_"+i]=g;
    return `<div class="history-item" style="cursor:pointer;" onclick="openGameDetail('game_${i}')">
      <div class="history-left"><div class="history-score">${num(g.score)} pts</div>
      <div class="history-meta">${g.word_count||0} mot${(g.word_count||0)>1?"s":""} · ${g.is_daily?"POP du jour":esc(levelName(g.level))}</div></div>
      <div class="history-right"><div class="history-level">${icon}</div>
      <div class="history-date">${date}</div><div style="font-size:9px;color:var(--dim);margin-top:2px;">voir →</div></div>
    </div>`;
  }).join("");
}

// ── STATISTIQUES ──
let profileWordStats = null;
let wordsTab = 0;

// Lit toutes les parties du joueur, par pages (le serveur en renvoie un nombre limité par requête)
let gamesCols = "score,word_count,words,level,is_daily,created_at,super_bonus";
async function fetchAllGames() {
  try { return await fetchAllGamesWith(gamesCols); }
  catch (e) {
    // Colonne super_bonus pas encore créée en base : on lit sans elle
    if (!/super_bonus/i.test(e?.message || "")) throw e;
    gamesCols = "score,word_count,words,level,is_daily,created_at";
    return await fetchAllGamesWith(gamesCols);
  }
}
async function fetchAllGamesWith(cols) {
  const all = [], PAGE = 1000;
  // On repart toujours du nombre de lignes déjà reçues, et on s'arrête sur une page vide :
  // ça marche quelle que soit la limite du serveur.
  while (all.length < 200000) {
    const from = all.length;
    const { data, error } = await sb.from("games")
      .select(cols)
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    if (!data || !data.length) break;
    all.push(...data);
  }
  return all;
}

function computeStats(all) {
  const total = all.length;
  const best = total ? Math.max(...all.map(g => g.score || 0)) : 0;
  const avg = total ? Math.round(all.reduce((s, g) => s + (g.score || 0), 0) / total) : 0;
  const words = all.reduce((s, g) => s + (g.word_count || 0), 0);
  const freq = new Map();
  let longest = "";
  all.forEach(g => (g.words || []).forEach(w => {
    const m = String(w).toUpperCase();
    freq.set(m, (freq.get(m) || 0) + 1);
    if (m.length > longest.length) longest = m;
  }));
  // Jours de jeu (heure locale) et record de jours consécutifs
  const dayKeys = [...new Set(all.map(g => new Date(g.created_at).toLocaleDateString("sv-SE")))].sort();
  let streak = 0, run = 0, prev = null;
  dayKeys.forEach(k => {
    const t = Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
    run = (prev !== null && t - prev === 86400000) ? run + 1 : 1;
    if (run > streak) streak = run;
    prev = t;
  });
  const daily = all.filter(g => g.is_daily);
  return {
    total, best, avg, words, freq, longest,
    distinct: freq.size,
    avgWords: total ? words / total : 0,
    days: dayKeys.length, streak,
    dailyCount: daily.length,
    dailyBest: daily.length ? Math.max(...daily.map(g => g.score || 0)) : 0,
  };
}

const WORD_TABS = [
  { label: "Tous", test: () => true },
  { label: "5 L",  test: w => w.length === 5 },
  { label: "6 L",  test: w => w.length === 6 },
  { label: "7 L",  test: w => w.length === 7 },
  { label: "8 L",  test: w => w.length === 8 },
  { label: "9 L",  test: w => w.length === 9 },
  { label: "10+",  test: w => w.length >= 10 },
];
const WORDS_SHOWN = 50;

function openWordsModal() {
  if (!profileWordStats) return;
  wordsTab = 0;
  renderWordsModal();
  document.getElementById("modal-words").classList.remove("hidden");
}
function setWordsTab(i) { wordsTab = i; renderWordsModal(); }
function closeWordsModal() { closeModal("modal-words"); }

function renderWordsModal() {
  const st = profileWordStats;
  const entries = [...st.freq.entries()];
  const tabs = WORD_TABS.map((t, i) => {
    const n = entries.filter(([w]) => t.test(w)).length;
    return `<button class="word-tab${i === wordsTab ? " active" : ""}" onclick="setWordsTab(${i})">${t.label}${n ? `<span class="tab-count">${n.toLocaleString("fr-FR")}</span>` : ""}</button>`;
  }).join("");
  const list = entries.filter(([w]) => WORD_TABS[wordsTab].test(w))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"));
  // Anagrammes : pour les 5 mots les plus fréquents de chaque longueur (pas dans « Tous »)
  const withAna = wordsTab > 0 ? list.slice(0, ANAGRAM_TOP).map(([w]) => w) : [];
  if (withAna.length) computeAnagrams(withAna);
  const rows = list.slice(0, WORDS_SHOWN).map(([w, n], i) => {
    let ana = "";
    if (i < withAna.length) {
      const a = anagramCache.get(w);
      if (a === undefined) ana = `<div class="wf-ana wf-ana-none">Anagrammes disponibles une fois le dictionnaire chargé</div>`;
      else if (!a.length) ana = `<div class="wf-ana wf-ana-none">Aucune anagramme</div>`;
      else {
        // d'abord les anagrammes jamais trouvées, puis celles déjà jouées
        const sorted = a.slice().sort((x, y) => (st.freq.has(x) - st.freq.has(y)) || x.localeCompare(y, "fr"));
        const shown = anagramOpen.has(w) ? sorted : sorted.slice(0, ANAGRAM_SHOWN);
        const more = sorted.length - shown.length;
        ana = `<div class="wf-ana"><span class="wf-ana-lbl">Anagrammes</span>${shown.map(x =>
          `<span class="wf-ana-chip${st.freq.has(x) ? " used" : ""}">${esc(x)}</span>`).join("")}${more > 0 ? `<button class="wf-ana-more" data-w="${esc(w)}" onclick="openAnagrams(this.dataset.w)">+${more}</button>` : ""}</div>`;
      }
    }
    return `<div class="wf-row-wrap"><div class="wf-row"><span class="wf-rank">${i + 1}</span><span class="wf-word">${esc(w)}</span><span class="wf-count">×${n}</span></div>${ana}</div>`;
  }).join("");
  const rest = list.length - WORDS_SHOWN;
  document.getElementById("words-content").innerHTML = `
    <div class="modal-title">Tes mots</div>
    <div class="wf-summary">${st.words.toLocaleString("fr-FR")} mots trouvés · ${st.distinct.toLocaleString("fr-FR")} mots différents</div>
    <div class="word-tabs wf-tabs">${tabs}</div>
    <div class="wf-head"><span>Les plus fréquents</span><span>Fois</span></div>
    ${rows || '<div style="text-align:center;color:var(--dim);font-size:13px;padding:16px;">Aucun mot de cette longueur</div>'}
    ${rest > 0 ? `<div class="wf-more">et ${rest.toLocaleString("fr-FR")} autre${rest > 1 ? "s" : ""}</div>` : ""}
    ${withAna.length ? `<div class="wf-legend"><span class="wf-ana-chip">MOT</span> jamais trouvé <span class="wf-ana-chip used">MOT</span> déjà joué</div>` : ""}`;
}

// ── ANAGRAMMES ──
const ANAGRAM_TOP = 5;      // mots les plus fréquents concernés, par longueur
const ANAGRAM_SHOWN = 8;    // anagrammes affichées au plus par mot
const anagramCache = new Map();
const anagramOpen = new Set();   // mots dont toutes les anagrammes sont dépliées
function openAnagrams(w) { anagramOpen.add(w); renderWordsModal(); }
const letterKey = w => w.split("").sort().join("");

// Un seul passage sur le dictionnaire pour tous les mots demandés
function computeAnagrams(words) {
  if (typeof DICT === "undefined" || !DICT.size) return;
  const todo = words.filter(w => !anagramCache.has(w));
  if (!todo.length) return;
  const byKey = new Map(), sums = new Set(), lens = new Set();
  const sumOf = w => { let s = 0; for (let i = 0; i < w.length; i++) s += w.charCodeAt(i); return s; };
  todo.forEach(w => {
    const k = letterKey(w);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(w);
    sums.add(w.length * 1000 + sumOf(w));
    lens.add(w.length);
    anagramCache.set(w, []);
  });
  for (const d of DICT) {
    if (!lens.has(d.length)) continue;
    if (!sums.has(d.length * 1000 + sumOf(d))) continue;   // filtre rapide avant le tri des lettres
    const owners = byKey.get(letterKey(d));
    if (owners) owners.forEach(w => { if (d !== w) anagramCache.get(w).push(d); });
  }
}

// ── PROGRESSION ──
let profileGames = [];
let progressMode = "all";
let progressPoint = null;
const PROGRESS_MODES = [
  { k: "all",   label: "Tout",        test: () => true },
  { k: "Slow",  label: "Prudent",      test: g => !g.is_daily && g.level === "Slow" },
  { k: "Cool",  label: "Cool",      test: g => !g.is_daily && g.level === "Cool" },
  { k: "Sharp", label: "Vif",         test: g => !g.is_daily && g.level === "Sharp" },
  { k: "Fast",  label: "Rapide",      test: g => !g.is_daily && g.level === "Fast" },
  { k: "daily", label: "POP du jour", test: g => g.is_daily },
];
function setProgressMode(k) { progressMode = k; progressPoint = null; renderProgress(); }
function setProgressPoint(i) { progressPoint = i; renderProgress(); }

function progressSeries(games) {
  if (!games.length) return { points: [], monthly: true };
  const t0 = new Date(games[0].created_at), t1 = new Date(games[games.length - 1].created_at);
  const monthly = (t1 - t0) / 86400000 > 182;   // plus de 6 mois : par mois, sinon par semaine
  const groups = new Map();
  games.forEach(g => {
    const d = new Date(g.created_at);
    let start;
    if (monthly) start = new Date(d.getFullYear(), d.getMonth(), 1);
    else { const wd = (d.getDay() + 6) % 7; start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - wd); }
    const key = start.toLocaleDateString("sv-SE");
    if (!groups.has(key)) groups.set(key, { start, sum: 0, n: 0, best: 0 });
    const p = groups.get(key);
    p.sum += g.score || 0; p.n++; p.best = Math.max(p.best, g.score || 0);
  });
  const points = [...groups.values()].sort((a, b) => a.start - b.start)
    .map(p => ({ ...p, avg: Math.round(p.sum / p.n) }));
  return { points, monthly };
}

function renderProgress() {
  const box = document.getElementById("progress-chart");
  if (!box) return;
  const modes = PROGRESS_MODES.filter(m => m.k === "all" || profileGames.some(m.test));
  const chips = modes.map(m => `<button class="pg-chip${m.k === progressMode ? " active" : ""}" onclick="setProgressMode('${m.k}')">${m.label}</button>`).join("");
  const mode = PROGRESS_MODES.find(m => m.k === progressMode) || PROGRESS_MODES[0];
  const { points, monthly } = progressSeries(profileGames.filter(mode.test));
  if (points.length < 2) {
    box.innerHTML = `<div class="pg-chips">${chips}</div><div class="pg-empty">Encore quelques ${monthly ? "mois" : "semaines"} de jeu et ta courbe de progression apparaîtra ici.</div>`;
    return;
  }
  const W = 350, H = 170, L = 38, Rm = 12, T = 12, B = 26;
  const max = Math.max(...points.map(p => p.avg));
  const step = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000].find(s => s * 4 >= max) || 10000;
  const top = Math.max(step, Math.ceil(max / step) * step);
  const x = i => L + (W - L - Rm) * (points.length === 1 ? 0.5 : i / (points.length - 1));
  const y = v => T + (H - T - B) * (1 - v / top);
  const grid = [0, top / 2, top].map(v =>
    `<line x1="${L}" x2="${W - Rm}" y1="${y(v)}" y2="${y(v)}" class="pg-grid"/><text x="${L - 6}" y="${y(v) + 3.5}" class="pg-ylbl">${v.toLocaleString("fr-FR")}</text>`).join("");
  const fmtP = (p, long) => monthly
    ? p.start.toLocaleDateString("fr-FR", long ? { month: "long", year: "numeric" } : { month: "short" })
    : (long ? "Semaine du " : "") + p.start.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  const idx = [...new Set([0, Math.round((points.length - 1) / 2), points.length - 1])];
  const xl = idx.map(i => `<text x="${x(i)}" y="${H - 8}" class="pg-xlbl" text-anchor="${i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}">${fmtP(points[i], false)}</text>`).join("");
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.avg).toFixed(1)}`).join(" ");
  const sel = progressPoint ?? points.length - 1;
  const dots = points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.avg)}" r="${i === sel ? 5 : 3}" class="pg-dot${i === sel ? " sel" : ""}"/><circle cx="${x(i)}" cy="${y(p.avg)}" r="13" class="pg-hit" onclick="setProgressPoint(${i})"/>`).join("");
  const p = points[sel];
  const first = points[0].avg, last = points[points.length - 1].avg;
  const delta = first ? Math.round((last - first) / first * 100) : 0;
  box.innerHTML = `<div class="pg-chips">${chips}</div>
    <svg viewBox="0 0 ${W} ${H}" class="pg-svg" role="img" aria-label="Score moyen par ${monthly ? "mois" : "semaine"}">${grid}<path d="${line}" class="pg-line"/>${dots}${xl}</svg>
    <div class="pg-caption"><strong>${fmtP(p, true)}</strong> : ${p.avg.toLocaleString("fr-FR")} points de moyenne sur ${p.n} partie${p.n > 1 ? "s" : ""}, meilleur score ${p.best.toLocaleString("fr-FR")}</div>
    <div class="pg-trend">Score moyen par ${monthly ? "mois" : "semaine"} · ${delta >= 0 ? "+" : ""}${delta} % depuis le début</div>`;
}

function toggleEditBox(id) {
  document.querySelectorAll(".profile-edit-box").forEach(el=>{if(el.id!==id)el.classList.remove("show");});
  document.getElementById(id).classList.toggle("show");
}

// ── EDIT PSEUDO ──
function checkEditPseudo() {
  const input=document.getElementById("edit-pseudo-input");
  const status=document.getElementById("edit-pseudo-status");
  const save=document.getElementById("edit-pseudo-save");
  const val=input.value.trim();
  save.disabled=true;
  if (val.length<3) { input.className="edit-input"; status.textContent=val.length>0?"3 car. minimum":""; status.className="edit-status taken"; return; }
  if (val.length>30) { input.className="edit-input taken"; status.textContent="30 car. maximum"; status.className="edit-status taken"; return; }
  if (PSEUDO_INTERDIT.test(val)) { input.className="edit-input taken"; status.textContent="Caractères non autorisés : < > \" ' ` & \\"; status.className="edit-status taken"; return; }
  if (val===userProfile?.pseudo) { input.className="edit-input ok"; status.textContent="Pseudo actuel"; status.className="edit-status ok"; return; }
  status.textContent="Vérification…"; status.className="edit-status checking"; input.className="edit-input";
  clearTimeout(editPseudoTimer);
  editPseudoTimer=setTimeout(async()=>{
    const {data}=await sb.from("profiles").select("id").eq("pseudo",val).maybeSingle();
    if(data){input.className="edit-input taken";status.textContent="❌ Pseudo déjà pris";status.className="edit-status taken";save.disabled=true;}
    else{input.className="edit-input ok";status.textContent="✓ Disponible";status.className="edit-status ok";save.disabled=false;}
  },500);
}

async function saveEditPseudo() {
  const val=document.getElementById("edit-pseudo-input").value.trim();
  if(!val||val.length<3||!currentUser) return;
  const btn=document.getElementById("edit-pseudo-save"); btn.disabled=true; btn.textContent="…";
  const {error}=await sb.from("profiles").update({pseudo:val}).eq("id",currentUser.id);
  if(error){showToast("Erreur: "+error.message);btn.textContent="OK";btn.disabled=false;return;}
  userProfile.pseudo=val;
  document.getElementById("profile-hero-pseudo").textContent=val;
  updateProfileUI();
  document.getElementById("edit-pseudo-box").classList.remove("show");
  showToast("Pseudo mis à jour !");
  btn.textContent="OK";
}

// ── EDIT EMOJI ──
function selectEditEmoji(e) {
  editEmojiSelected=e;
  document.querySelectorAll("#edit-emoji-pick .emoji-opt").forEach(el=>el.classList.toggle("sel",el.dataset.emoji===e));
  document.getElementById("edit-emoji-save").disabled=(e===userProfile?.emoji);
}
async function saveEditEmoji() {
  if(!editEmojiSelected||!currentUser) return;
  const btn=document.getElementById("edit-emoji-save"); btn.disabled=true; btn.textContent="…";
  const {error}=await sb.from("profiles").update({emoji:editEmojiSelected}).eq("id",currentUser.id);
  if(error){showToast("Erreur: "+error.message);btn.textContent="Enregistrer";btn.disabled=false;return;}
  userProfile.emoji=editEmojiSelected;
  document.getElementById("profile-hero-emoji").textContent=editEmojiSelected;
  updateProfileUI();
  document.getElementById("edit-emoji-box").classList.remove("show");
  showToast("Emoji mis à jour !");
  btn.textContent="Enregistrer";
}

// ── GAME DETAIL ──
function openGameDetail(key) {
  const g = gameDetailStore[key];
  if (!g) { showToast("Détail non disponible"); return; }
  const d = new Date(g.created_at);
  const date = d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
  const legacyIcons = {"Moon":"🌙","Star":"⭐","Comet":"☄️","Nova":"🌟","Supernova":"💫","Insane":"🐦‍🔥"};
  const icon = DIFFICULTY.find(d=>d.label===g.level)?.icon || legacyIcons[g.level] || "🎮";
  const words = g.words || [];
  const modeTag = g.is_daily ? "POP du jour" : esc(levelName(g.level));
  document.getElementById("game-detail-content").innerHTML = `
    <div class="detail-header">
      <div style="font-size:11px;letter-spacing:.15em;text-transform:uppercase;color:var(--dim);margin-bottom:6px;">${modeTag} · ${date}</div>
      <div class="detail-score">${g.score}</div>
      <div class="detail-meta">${g.is_daily ? POP_MINI + " du jour" : icon + " " + esc(levelName(g.level))} · ${g.word_count||0} mot${(g.word_count||0)>1?"s":""} trouvé${(g.word_count||0)>1?"s":""}</div>
    </div>
    ${words.length > 0
      ? `<div style="font-size:10px;letter-spacing:.15em;text-transform:uppercase;color:var(--dim);margin-bottom:8px;font-weight:700;">Mots trouvés</div>
         <div class="detail-words">${words.map(w=>`<span class="detail-chip">${esc(w)}</span>`).join("")}</div>`
      : `<div style="text-align:center;color:var(--dim);font-size:13px;padding:16px;">Aucun mot enregistré pour cette partie</div>`
    }`;
  document.getElementById("modal-game-detail").classList.remove("hidden");
}

// ── SAVE GAME ──
async function saveGame(score, wordList, level) {
  if (!currentUser) return;
  allGamesCache = null;
  const row = {
    user_id: currentUser.id, score, word_count: wordList.length,
    words: wordList, level, is_daily: isDailyMode,
    super_bonus: state.superBonus || 0,
    created_at: new Date().toISOString()
  };
  let { error } = await sb.from("games").insert(row);
  // Si la colonne super_bonus n'existe pas encore en base, la partie est enregistrée sans elle
  if (error && /super_bonus/i.test(error.message || "")) {
    delete row.super_bonus;
    ({ error } = await sb.from("games").insert(row));
  }
  if (!error && !isDuelMode && typeof checkAchievements === "function") checkAchievements();
  if (userProfile && score > (userProfile.best_score||0)) {
    await sb.from("profiles").update({best_score:score}).eq("id",currentUser.id);
    userProfile.best_score = score;
  }
}

// ── SUPPRESSION COMPTE ──
function toggleDeleteConfirm() { document.getElementById("delete-confirm").classList.toggle("show"); }
async function deleteAccount() {
  if(!currentUser) return;
  const btn=document.querySelector(".btn-delete-confirm"); if(btn){btn.disabled=true;btn.textContent="…";}
  try {
    // Supprime d'un coup parties, duels, profil et compte de connexion (fonction côté base)
    const { error } = await sb.rpc("delete_my_account");
    if (error) throw error;
    await sb.auth.signOut();
    currentUser=null; userProfile=null; allGamesCache=null;
    updateProfileUI();
    document.querySelectorAll(".modal-overlay").forEach(el=>el.classList.add("hidden"));
    showToast("Compte supprimé."); showScreen("auth");
  } catch(e) { showToast("Erreur: "+e.message); if(btn){btn.disabled=false;btn.textContent="Supprimer";} }
}

