// ════════════════════════════════════════════════
//  POP LETTERS · duel.js
//  Mode Duel : défi direct entre amis, défi par code,
//  « Mes duels », revanche, résultats et alertes
//  Chargé après friends.js et avant ui.js
// ════════════════════════════════════════════════

const DUEL_DAYS = 3;          // durée de validité d'un défi
let duelsCache = [];          // mes duels, du plus récent au plus ancien
let duelProfiles = {};        // profils des adversaires (emoji, pseudo)
let hostLevelIdx = null;
let pendingOpponent = null;   // { id, pseudo } quand on défie un ami

// ── OUTILS ──
function duelSide(d) {
  const me = currentUser?.id;
  const host = d.player1_id === me;
  const oppId = host ? d.player2_id : d.player1_id;
  return {
    host,
    myDone:  !!(host ? d.player1_done : d.player2_done),
    oppDone: !!(host ? d.player2_done : d.player1_done),
    myScore:  num(host ? d.player1_score : d.player2_score),
    oppScore: num(host ? d.player2_score : d.player1_score),
    oppId,
    oppPseudo: (host ? d.player2_pseudo : d.player1_pseudo) || duelProfiles[oppId]?.pseudo || (oppId ? "Adversaire" : null),
    oppEmoji: duelProfiles[oppId]?.emoji || "👤",
    levelIdx: Math.max(0, DIFFICULTY.findIndex(x => x.label === d.player1_level)),
  };
}
const duelExpired = d => !!(d.expires_at && new Date(d.expires_at) < new Date());
function duelCategory(d) {
  const s = duelSide(d);
  if (s.myDone && s.oppDone) return "done";
  if (duelExpired(d)) return "expired";
  return s.myDone ? "wait" : "play";
}
function duelOutcome(d) {
  const s = duelSide(d);
  if (!(s.myDone && s.oppDone)) return null;
  return s.myScore > s.oppScore ? "win" : s.myScore < s.oppScore ? "lose" : "tie";
}
// Mémoire locale propre à chaque joueur (plusieurs comptes peuvent partager un appareil)
const lsKey = key => key + ":" + (currentUser?.id || "anon");
function lsSet(key) { try { return new Set(JSON.parse(localStorage.getItem(lsKey(key)) || "[]")); } catch (e) { return new Set(); } }
function lsSave(key, set) { try { localStorage.setItem(lsKey(key), JSON.stringify([...set].slice(-300))); } catch (e) {} }

// ── CHARGEMENT ──
async function loadMyDuels() {
  if (!currentUser) { duelsCache = []; return duelsCache; }
  const me = currentUser.id;
  const { data, error } = await sb.from("duels").select("*")
    .or(`player1_id.eq.${me},player2_id.eq.${me}`)
    .order("created_at", { ascending: false }).limit(100);
  if (error) return duelsCache;
  duelsCache = data || [];
  const ids = [...new Set(duelsCache.map(d => d.player1_id === me ? d.player2_id : d.player1_id).filter(Boolean))]
    .filter(id => !duelProfiles[id]);
  if (ids.length) {
    const { data: profs } = await sb.from("profiles").select("id, pseudo, emoji").in("id", ids);
    (profs || []).forEach(p => { duelProfiles[p.id] = p; });
  }
  return duelsCache;
}

// Bilan contre un adversaire : { win, lose, tie }
function duelRecordAgainst(oppId) {
  const r = { win: 0, lose: 0, tie: 0 };
  duelsCache.forEach(d => { if (duelSide(d).oppId === oppId) { const o = duelOutcome(d); if (o) r[o]++; } });
  return r;
}

// ── ÉCRAN PRINCIPAL DU DUEL ──
function openDuelModal() { openModal("modal-duel"); renderDuelHome(); }

async function renderDuelHome() {
  const box = document.getElementById("duel-content");
  if (!currentUser) {
    box.innerHTML = `<div class="guest-box"><p>Crée un compte pour défier tes amis et retrouver tes duels.</p>
      <button class="auth-btn" style="font-size:14px;padding:11px;" onclick="closeModal('modal-duel');showScreen('auth')">Se connecter</button></div>`;
    return;
  }
  box.innerHTML = `
    <div class="duel-actions">
      <button class="duel-action" onclick="pickFriendToDuel()"><span class="duel-action-icon">👥</span><span><strong>Défier un ami</strong><small>Le défi arrive directement dans son menu Duel</small></span></button>
      <button class="duel-action" onclick="startCreateDuel(null)"><span class="duel-action-icon">🔗</span><span><strong>Défi par code</strong><small>Pour inviter quelqu'un qui n'est pas encore ton ami</small></span></button>
      <button class="duel-action" onclick="renderJoinDuel()"><span class="duel-action-icon">🎯</span><span><strong>Rejoindre avec un code</strong><small>Tu as reçu un code ? Entre-le ici</small></span></button>
    </div>
    <div id="my-duels"><div class="duel-empty">Chargement de tes duels…</div></div>`;
  await loadMyDuels();
  renderMyDuels();
  refreshSocialBadges();
}

function duelRow(d) {
  const s = duelSide(d), cat = duelCategory(d), lv = DIFFICULTY[s.levelIdx];
  let status, right = "";
  if (cat === "play") status = s.oppDone ? `${esc(s.oppPseudo)} a joué, à toi !` : (s.host ? "Joue ta partie" : "Te défie, à toi de jouer");
  else if (cat === "wait") status = s.oppId ? `En attente de ${esc(s.oppPseudo)}` : `En attente d'un adversaire · code ${esc(d.code)}`;
  else if (cat === "expired") status = "Défi expiré";
  else {
    const o = duelOutcome(d);
    status = o === "win" ? "Victoire" : o === "lose" ? "Défaite" : "Égalité";
    right = `<span class="duel-row-score ${o}">${s.myScore} · ${s.oppScore}</span>`;
  }
  if (cat === "wait") right = `<span class="duel-row-score">${s.myScore} pts</span>`;
  const seen = lsSet("pl_seen_duels");
  const isNew = (cat === "done" && !seen.has(d.id)) || (cat === "play" && !s.host && !seen.has(d.id + ":inv"));
  return `<button class="duel-row" data-id="${esc(d.id)}" onclick="duelRowClick(this.dataset.id)">
    <span class="duel-row-emoji">${s.oppId ? esc(s.oppEmoji) : "🔗"}</span>
    <span class="duel-row-main"><span class="duel-row-name">${s.oppId ? esc(s.oppPseudo) : "Défi par code"}${isNew ? '<span class="duel-new">nouveau</span>' : ""}</span>
      <span class="duel-row-status">${lv.icon} ${lv.name} · ${status}</span></span>
    ${right}<span class="more-chev">›</span></button>`;
}

function renderMyDuels() {
  const el = document.getElementById("my-duels");
  if (!el) return;
  const groups = { play: [], wait: [], done: [] };
  duelsCache.forEach(d => { const c = duelCategory(d); (c === "expired" ? groups.done : groups[c]).push(d); });
  const section = (title, list, empty) => `
    <div class="profile-section-title">${title}${list.length ? ` · ${list.length}` : ""}</div>
    ${list.length ? `<div class="duel-list">${list.map(duelRow).join("")}</div>` : `<div class="duel-empty">${empty}</div>`}`;
  el.innerHTML =
    section("À jouer", groups.play, "Aucun duel ne t'attend.") +
    section("En attente de l'adversaire", groups.wait, "Aucun duel en attente.") +
    section("Terminés", groups.done.slice(0, 20), "Pas encore de duel terminé.");
}

function duelRowClick(id) {
  const d = duelsCache.find(x => x.id === id);
  if (!d) return;
  const cat = duelCategory(d);
  if (cat === "play") renderDuelConfirm(d, false);
  else showDuelResult(id);
}

// ── CRÉER UN DÉFI ──
async function pickFriendToDuel() {
  const box = document.getElementById("duel-content");
  box.innerHTML = `<div class="duel-empty">Chargement de tes amis…</div>`;
  const friends = await getFriends();
  if (!friends.length) {
    box.innerHTML = `<div class="soon-box"><div class="soon-emoji">👥</div>
      <p><strong>Tu n'as pas encore d'amis dans le jeu.</strong></p>
      <p>Ajoute-les par leur pseudo ou envoie-leur ton lien d'invitation.</p></div>
      <button class="duel-join-btn" onclick="closeModal('modal-duel');openFriendsModal()">Ajouter des amis</button>
      <button class="btn-link" onclick="renderDuelHome()">← Retour</button>`;
    return;
  }
  box.innerHTML = `<div class="duel-hint">Qui veux-tu défier ?</div>
    <div class="duel-list">${friends.map(f => `<button class="duel-row" data-id="${esc(f.id)}" data-pseudo="${esc(f.pseudo || "")}" onclick="startCreateDuel({id:this.dataset.id,pseudo:this.dataset.pseudo})">
      <span class="duel-row-emoji">${esc(f.emoji || "👤")}</span>
      <span class="duel-row-main"><span class="duel-row-name">${esc(f.pseudo || "Joueur")}</span></span><span class="more-chev">›</span></button>`).join("")}</div>
    <button class="btn-link" onclick="renderDuelHome()">← Retour</button>`;
}

function startCreateDuel(opponent) {
  pendingOpponent = opponent || null;
  hostLevelIdx = null;
  const levelOptions = DIFFICULTY.map((d, i) =>
    `<div class="duel-level-opt" data-idx="${i}" onclick="selectDuelLevel(${i})">
      <span class="duel-level-icon">${d.icon}</span>
      <span class="duel-level-name">${d.name}</span>
      <span class="duel-level-speed">1 carte / ${d.ms / 1000}s</span>
    </div>`).join("");
  document.getElementById("duel-content").innerHTML = `
    <div class="duel-hint">${opponent ? `Défi contre <strong>${esc(opponent.pseudo)}</strong>. ` : ""}Choisis le niveau du duel :
      <strong>vous jouerez tous les deux à ce niveau</strong>, avec les mêmes lettres.</div>
    <div class="duel-level-list" id="duel-level-list">${levelOptions}</div>
    <button class="duel-join-btn" id="btn-create-duel" onclick="createDuel()" disabled style="margin-top:14px;opacity:.4;">
      ${opponent ? "ENVOYER LE DÉFI →" : "CRÉER LE DÉFI →"}
    </button>
    <button class="btn-link" onclick="renderDuelHome()">← Retour</button>`;
}

function selectDuelLevel(idx) {
  hostLevelIdx = idx;
  document.querySelectorAll(".duel-level-opt").forEach(el => el.classList.toggle("sel", parseInt(el.dataset.idx) === idx));
  const btn = document.getElementById("btn-create-duel");
  if (btn) { btn.disabled = false; btn.style.opacity = "1"; }
}

async function createDuel() {
  if (!currentUser) { showToast("Connecte-toi pour créer un défi"); return; }
  if (hostLevelIdx === null) return;
  const btn = document.getElementById("btn-create-duel");
  if (btn) { btn.disabled = true; btn.textContent = "…"; }
  const code = genDuelCode();
  const seed = Math.floor(Math.random() * 999999);
  const level = DIFFICULTY[hostLevelIdx].label;
  const row = {
    code, seed,
    player1_id: currentUser.id,
    player1_pseudo: userProfile?.pseudo || "Anonyme",
    player1_level: level,
    status: "waiting",
    expires_at: new Date(Date.now() + DUEL_DAYS * 86400000).toISOString(),
    created_at: new Date().toISOString(),
  };
  if (pendingOpponent) { row.player2_id = pendingOpponent.id; row.player2_level = level; }
  const { data, error } = await sb.from("duels").insert(row).select().single();
  if (error || !data) {
    showToast(pendingOpponent ? "Impossible d'envoyer ce défi : êtes-vous bien amis ?" : "Erreur lors de la création du défi");
    if (btn) { btn.disabled = false; btn.textContent = "RÉESSAYER"; }
    return;
  }
  duelsCache.unshift(data);
  const lv = DIFFICULTY[hostLevelIdx];
  document.getElementById("duel-content").innerHTML = pendingOpponent ? `
    <div class="duel-code-display">
      <div class="soon-emoji">⚔️</div>
      <div style="font-size:15px;margin-top:6px;">Défi envoyé à <strong>${esc(pendingOpponent.pseudo)}</strong></div>
      <div class="duel-code-hint">Niveau ${lv.icon} ${lv.name} · valable ${DUEL_DAYS} jours<br>Il le trouvera dans son menu Duel.</div>
    </div>
    <button class="duel-join-btn" style="background:linear-gradient(135deg,var(--coral),var(--amber));"
      data-id="${esc(data.id)}" onclick="closeModal('modal-duel');launchDuelGame(this.dataset.id,${num(data.seed)},${hostLevelIdx})">🚀 JOUER MA PARTIE</button>
    <button class="btn-link" onclick="renderDuelHome()">Plus tard</button>` : `
    <div class="duel-code-display">
      <div style="font-size:12px;color:var(--dim);margin-bottom:8px;letter-spacing:.1em;">CODE DÉFI</div>
      <div class="duel-code">${esc(code)}</div>
      <div class="duel-code-hint">Niveau ${lv.icon} ${lv.name} · valable ${DUEL_DAYS} jours</div>
    </div>
    <button class="duel-join-btn" onclick="shareDuelCode('${esc(code)}')">📤 Partager le défi</button>
    <button class="duel-join-btn" style="margin-top:8px;background:linear-gradient(135deg,var(--coral),var(--amber));"
      data-id="${esc(data.id)}" onclick="closeModal('modal-duel');launchDuelGame(this.dataset.id,${num(data.seed)},${hostLevelIdx})">🚀 JOUER MA PARTIE</button>
    <button class="btn-link" onclick="renderDuelHome()">Plus tard</button>`;
  pendingOpponent = null;
}

// ── REJOINDRE AVEC UN CODE ──
function renderJoinDuel(prefill) {
  document.getElementById("duel-content").innerHTML = `
    <div class="duel-hint">Entre le code reçu de ton adversaire</div>
    <input class="duel-code-input" id="join-code-input" placeholder="XXXXXX" maxlength="6" value="${esc(prefill || "")}"
      oninput="this.value=this.value.toUpperCase().replace(/[^A-Z0-9]/g,'')"/>
    <button class="duel-join-btn" style="margin-top:10px;" onclick="lookupDuel()">RECHERCHER →</button>
    <button class="btn-link" onclick="renderDuelHome()">← Retour</button>`;
}

let pendingJoin = null;
async function lookupDuel() {
  const code = (document.getElementById("join-code-input").value || "").trim().toUpperCase();
  if (code.length < 6) { showToast("Code invalide"); return; }
  const { data, error } = await sb.from("duels").select("*").eq("code", code).maybeSingle();
  if (error || !data) { showToast("Code introuvable"); return; }
  if (duelExpired(data)) { showToast("Ce défi a expiré"); return; }
  if (data.player1_id === currentUser?.id) { showToast("C'est ton propre défi : partage le code avec ton adversaire"); return; }
  if (data.player2_id && data.player2_id !== currentUser?.id) { showToast("Ce défi a déjà un adversaire"); return; }
  if (data.player2_done) { showDuelResult(data.id); return; }
  pendingJoin = data;
  renderDuelConfirm(data, true);
}

// Écran de confirmation avant de lancer une partie défi
function duelTimeLeft(d) {
  if (!d.expires_at) return "";
  const ms = new Date(d.expires_at) - new Date();
  if (ms <= 0) return "";
  const h = Math.floor(ms / 3600000);
  if (h >= 48) return `Expire dans ${Math.ceil(ms / 86400000)} jours`;
  if (h >= 1) return `Expire dans ${h} h`;
  return "Expire dans moins d'une heure";
}

let confirmDuel = null;
function renderDuelConfirm(d, viaCode) {
  confirmDuel = { d, viaCode };
  const s = duelSide(d);
  const lvIdx = Math.max(0, DIFFICULTY.findIndex(x => x.label === d.player1_level));
  const lv = DIFFICULTY[lvIdx];
  const opp = s.host ? (s.oppId ? s.oppPseudo : "") : (d.player1_pseudo || "un joueur");
  let who;
  if (s.host) who = opp ? `Ton défi contre <strong>${esc(opp)}</strong>` : "Ton défi par code";
  else who = `<strong>${esc(opp)}</strong> te défie`;
  const oppState = s.oppDone ? `${esc(s.host ? opp : (d.player1_pseudo || "Ton adversaire"))} a déjà joué : son score te sera révélé à la fin.` : "Mêmes lettres pour vous deux.";
  const left = duelTimeLeft(d);
  document.getElementById("duel-content").innerHTML = `
    <div class="duel-code-display">
      <div class="soon-emoji">⚔️</div>
      <div style="font-size:15px;margin-top:6px;">${who}</div>
      <div class="duel-code-hint">Niveau imposé : ${lv.icon} ${lv.name}<br>${oppState}${left ? `<br>${left}` : ""}</div>
    </div>
    <div class="duel-hint" style="margin-top:12px;">La partie démarre dès que tu appuies sur le bouton. Une seule partie possible pour ce défi.</div>
    <button class="duel-join-btn" style="margin-top:4px;background:linear-gradient(135deg,var(--coral),var(--amber));" onclick="confirmDuelPlay()">🚀 Lancer la partie maintenant</button>
    <button class="duel-join-btn ghost" style="margin-top:10px;" onclick="confirmDuelLater()">⏳ Jouer plus tard</button>`;
}

async function confirmDuelPlay() {
  if (!confirmDuel) return;
  const { d } = confirmDuel; confirmDuel = null; pendingJoin = null;
  await playExistingDuel(d);
}

// Plus tard : un défi rejoint par code est rattaché au joueur pour apparaître dans « À jouer »
async function confirmDuelLater() {
  if (!confirmDuel) { renderDuelHome(); return; }
  const { d, viaCode } = confirmDuel; confirmDuel = null; pendingJoin = null;
  if (viaCode && d.player1_id !== currentUser.id && !d.player2_pseudo) {
    const ok = await attachToDuel(d);
    if (!ok) { showToast("Impossible de rejoindre ce défi"); return; }
    showToast("⚔️ Défi ajouté à « À jouer »");
  }
  const seen = lsSet("pl_seen_duels"); seen.add(d.id + ":inv"); lsSave("pl_seen_duels", seen);
  renderDuelHome();
  refreshSocialBadges(false);
}

async function attachToDuel(d) {
  const { error } = await sb.from("duels").update({
    player2_id: currentUser.id,
    player2_pseudo: userProfile?.pseudo || "Anonyme",
    player2_level: d.player1_level,
    status: "ready",
  }).eq("id", d.id);
  if (error) return false;
  d.player2_id = currentUser.id; d.player2_pseudo = userProfile?.pseudo || "Anonyme"; d.player2_level = d.player1_level;
  return true;
}

// Lance un duel déjà existant (défi reçu, défi par code, ou mon propre défi pas encore joué)
async function playExistingDuel(d) {
  const lvIdx = Math.max(0, DIFFICULTY.findIndex(x => x.label === d.player1_level));
  if (d.player1_id !== currentUser.id && !d.player2_pseudo) {
    if (!(await attachToDuel(d))) { showToast("Impossible de rejoindre ce défi"); return; }
  }
  const seen = lsSet("pl_seen_duels"); seen.add(d.id + ":inv"); lsSave("pl_seen_duels", seen);
  closeModal("modal-duel");
  launchDuelGame(d.id, d.seed, lvIdx);
}

// ── LANCER LA PARTIE DÉFI ──
function launchDuelGame(duelDbId, seed, levelIdx) {
  document.querySelectorAll(".modal-overlay").forEach(el => el.classList.add("hidden"));
  isDuelMode  = true;
  isDailyMode = false;
  duelId      = duelDbId;
  const idx = parseInt(levelIdx) || 0;
  state.diffIdx = idx;
  state.deck    = seededShuffle([...LETTER_POOL], parseInt(seed));
  state.lastCardTimer = null;
  startGame();
  state.diffIdx = idx;
  isDuelMode = true;
}

// ── SAUVEGARDER LE RÉSULTAT DÉFI ──
async function saveDuelScore(score, wordList) {
  if (!duelId || !currentUser) return;
  const { data } = await sb.from("duels").select("player1_id, player1_done, player2_done").eq("id", duelId).single();
  if (!data) return;
  const isHost = data.player1_id === currentUser.id;
  const level  = DIFFICULTY[state.diffIdx].label;
  const { len, fig, figLabel } = calcBonus(state.wordList);
  const base   = state.wordList.reduce((s, w) => s + w.length, 0);
  const detail = { base, bonusLength: len, bonusFigure: fig, figureLabel: figLabel || null,
                   superBonus: (state.superBonus || 0) * SUPER_BONUS };
  const update = isHost ? {
    player1_score: score, player1_words: wordList, player1_level: level,
    player1_score_detail: detail, player1_done: true,
    status: data.player2_done ? "done" : "waiting_guest"
  } : {
    player2_score: score, player2_words: wordList, player2_level: level,
    player2_score_detail: detail, player2_done: true,
    status: data.player1_done ? "done" : "waiting_host"
  };
  await sb.from("duels").update(update).eq("id", duelId);
}

// ── AFFICHER LE RÉSULTAT D'UN DÉFI ──
async function showDuelResult(id) {
  const theId = id || duelId;
  if (!theId) return;
  const { data } = await sb.from("duels").select("*").eq("id", theId).single();
  if (!data) return;
  const i = duelsCache.findIndex(x => x.id === data.id);
  if (i >= 0) duelsCache[i] = data; else duelsCache.unshift(data);
  if (data.player1_id && data.player2_id && (!duelProfiles[data.player1_id] || !duelProfiles[data.player2_id])) await loadMyDuels();

  const s = duelSide(data);
  const isHost = s.host;
  const myPseudo = (isHost ? data.player1_pseudo : data.player2_pseudo) || userProfile?.pseudo || "Toi";

  function playerCol(pseudo, level, score, detail, words, done, isOpponent) {
    if (!done) return `<div class="duel-col"><div class="duel-col-header">${esc(pseudo || "Adversaire")}</div>
      <div class="duel-col-waiting">⏳ En attente<br>de sa partie</div></div>`;
    if (isOpponent && !s.myDone) return `<div class="duel-col"><div class="duel-col-header">${esc(pseudo)}</div>
      <div class="duel-col-waiting">🔒 Score masqué<br>Joue d'abord !</div></div>`;
    const winner = s.myDone && s.oppDone && !isOpponent && s.myScore > s.oppScore;
    const d = detail || {};
    return `<div class="duel-col${winner ? " duel-col-win" : ""}">
      <div class="duel-col-header">${esc(pseudo)}${!isOpponent ? " (toi)" : ""}</div>
      <div class="duel-col-level">${DIFFICULTY.find(x => x.label === level)?.icon || "🎮"} ${esc(levelName(level))}</div>
      <div class="duel-col-score">${num(score)} pts</div>
      <div class="duel-col-detail">
        <div class="duel-detail-row"><span>Lettres</span><span>${num(d.base)} pts</span></div>
        <div class="duel-detail-row"><span>Bonus longueur</span><span>+${num(d.bonusLength)} pts</span></div>
        ${d.bonusFigure ? `<div class="duel-detail-row"><span>${esc(d.figureLabel || "Figure")}</span><span>+${num(d.bonusFigure)} pts</span></div>` : ""}
        ${d.superBonus ? `<div class="duel-detail-row"><span>Super bonus</span><span>+${num(d.superBonus)} pts</span></div>` : ""}
      </div>
      <div class="duel-col-words">
        <div class="duel-words-title">${(words || []).length} mot${(words || []).length > 1 ? "s" : ""}</div>
        <div class="duel-words-list">${(words || []).map(w => `<span class="detail-chip">${esc(w)}</span>`).join("")}</div>
      </div></div>`;
  }
  const P = isHost ? "player1" : "player2", O = isHost ? "player2" : "player1";
  const outcome = duelOutcome(data);
  const banner = outcome ? `<div class="duel-result-banner ${outcome}">${
    outcome === "win" ? "🏆 Tu gagnes !" : outcome === "tie" ? "🤝 Égalité !" : "💪 " + esc(s.oppPseudo) + " gagne !"}</div>` : "";
  const rec = s.oppId ? duelRecordAgainst(s.oppId) : null;
  const recLine = rec && (rec.win + rec.lose + rec.tie) ? `<div class="duel-record">Contre ${esc(s.oppPseudo)} : ${rec.win} victoire${rec.win > 1 ? "s" : ""} · ${rec.lose} défaite${rec.lose > 1 ? "s" : ""} · ${rec.tie} égalité${rec.tie > 1 ? "s" : ""}</div>` : "";

  document.getElementById("game-detail-content").innerHTML = `
    <div class="modal-title" style="margin-bottom:12px;">⚔️ Duel${s.oppId ? " contre " + esc(s.oppPseudo) : ""}</div>
    ${banner}${recLine}
    <div class="duel-result-table">
      ${playerCol(myPseudo, data[P + "_level"] || data.player1_level, data[P + "_score"], data[P + "_score_detail"], data[P + "_words"], s.myDone, false)}
      ${playerCol(s.oppPseudo, data[O + "_level"] || data.player1_level, data[O + "_score"], data[O + "_score_detail"], data[O + "_words"], s.oppDone, true)}
    </div>
    ${outcome && s.oppId ? `<button class="duel-join-btn" style="margin-top:16px;background:linear-gradient(135deg,var(--coral),var(--amber));" data-id="${esc(s.oppId)}" data-pseudo="${esc(s.oppPseudo)}" onclick="rematch(this.dataset.id,this.dataset.pseudo)">🔁 Revanche</button>` : ""}
    <button class="duel-join-btn" style="margin-top:10px;" onclick="closeModal('modal-game-detail');openDuelModal()">Mes duels</button>`;

  if (outcome) { const seen = lsSet("pl_seen_duels"); seen.add(data.id); lsSave("pl_seen_duels", seen); refreshSocialBadges(); }
  closeModal("modal-duel");
  document.getElementById("modal-game-detail").classList.remove("hidden");
}

// Revanche : défi direct si vous êtes amis, sinon défi par code
async function rematch(oppId, oppPseudo) {
  closeModal("modal-game-detail");
  openModal("modal-duel");
  const friends = await getFriends();
  startCreateDuel(friends.some(f => f.id === oppId) ? { id: oppId, pseudo: oppPseudo } : null);
}

function genDuelCode() {
  const c = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
}

function shareDuelCode(code) {
  const url = location.origin + location.pathname + "?duel=" + encodeURIComponent(code);
  const text = `Je te défie sur POP LETTERS ! Code : ${code}\nMêmes lettres, même niveau, valable ${DUEL_DAYS} jours.\n${url}`;
  if (navigator.share) navigator.share({ title: "POP LETTERS · Défi", text }).catch(() => {});
  else { navigator.clipboard?.writeText(text); showToast("Défi copié !"); }
}

// ── PASTILLES ET ALERTES ──
async function refreshSocialBadges(announce) {
  if (!currentUser) { setNavBadge("duel", 0); setNavBadge("friends", 0); return; }
  await Promise.all([loadMyDuels(), loadFriendships()]);
  const seen = lsSet("pl_seen_duels");
  let notified = lsSet("pl_notified_duels");
  const firstRun = (() => { try { return localStorage.getItem(lsKey("pl_notified_duels")) === null; } catch (e) { return false; } })();

  const toPlay = duelsCache.filter(d => duelCategory(d) === "play");
  const unseenDone = duelsCache.filter(d => duelCategory(d) === "done" && !seen.has(d.id));
  if (firstRun) {           // premier lancement : les anciens duels ne déclenchent pas d'alerte
    duelsCache.forEach(d => { notified.add(d.id); notified.add(d.id + ":inv"); if (duelCategory(d) === "done") seen.add(d.id); });
    lsSave("pl_seen_duels", seen); lsSave("pl_notified_duels", notified);
  }
  setNavBadge("duel", toPlay.length + duelsCache.filter(d => duelCategory(d) === "done" && !lsSet("pl_seen_duels").has(d.id)).length);
  setNavBadge("friends", incomingRequests().length);

  if (announce && !firstRun) {
    const msgs = [];
    unseenDone.filter(d => !notified.has(d.id)).forEach(d => {
      const s = duelSide(d), o = duelOutcome(d);
      msgs.push(`⚔️ Duel contre ${s.oppPseudo} : ${o === "win" ? "tu gagnes !" : o === "lose" ? "tu perds." : "égalité !"}`);
      notified.add(d.id);
    });
    toPlay.filter(d => !duelSide(d).host && !notified.has(d.id + ":inv")).forEach(d => {
      msgs.push(`⚔️ ${duelSide(d).oppPseudo} te défie !`);
      notified.add(d.id + ":inv");
    });
    incomingRequests().filter(f => !notified.has("f:" + f.id)).forEach(f => {
      msgs.push(`👥 ${friendProfiles[f.requester]?.pseudo || "Un joueur"} veut être ton ami`);
      notified.add("f:" + f.id);
    });
    lsSave("pl_notified_duels", notified);
    if (msgs.length) showToast(msgs.length > 1 ? `${msgs[0]} (+${msgs.length - 1})` : msgs[0]);
  }
}

// Vérifie régulièrement les nouveautés quand le jeu est ouvert (hors partie en cours)
setInterval(() => {
  if (document.visibilityState === "visible" && currentUser && state.screen !== "game") refreshSocialBadges(true);
}, 90000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && currentUser && state.screen !== "game") refreshSocialBadges(true);
});
