// ════════════════════════════════════════════════
//  POP LETTERS · friends.js
//  Amis : recherche par pseudo, demandes, lien d'invitation,
//  liste avec bilan des duels et bouton « Défier »
//  Chargé après menu.js et avant duel.js
// ════════════════════════════════════════════════

let friendships = [];         // lignes de la table friendships qui me concernent
let friendProfiles = {};      // id → { id, pseudo, emoji, best_score }
let friendSearchResults = null;
let friendRemoveArmed = null; // id de l'amitié en attente de confirmation de retrait

// ── CHARGEMENT ──
async function loadFriendships() {
  if (!currentUser) { friendships = []; return friendships; }
  const me0 = currentUser.id;
  const { data, error } = await sb.from("friendships").select("*")
    .or(`requester.eq.${me0},addressee.eq.${me0}`).order("created_at", { ascending: false });
  if (error) return friendships;
  friendships = data || [];
  const me = currentUser.id;
  const ids = [...new Set(friendships.map(f => f.requester === me ? f.addressee : f.requester))];
  if (ids.length) {
    const { data: profs } = await sb.from("profiles").select("id, pseudo, emoji, best_score").in("id", ids);
    (profs || []).forEach(p => { friendProfiles[p.id] = p; });
  }
  return friendships;
}

const otherId = f => (f.requester === currentUser?.id ? f.addressee : f.requester);
function incomingRequests() { return friendships.filter(f => f.status === "pending" && f.addressee === currentUser?.id); }
function outgoingRequests() { return friendships.filter(f => f.status === "pending" && f.requester === currentUser?.id); }

// Liste des amis confirmés, triés par pseudo
async function getFriends() {
  await loadFriendships();
  return friendships.filter(f => f.status === "accepted")
    .map(f => ({ fid: f.id, ...(friendProfiles[otherId(f)] || { id: otherId(f) }) , id: otherId(f) }))
    .sort((a, b) => (a.pseudo || "").localeCompare(b.pseudo || "", "fr"));
}

// ── FENÊTRE AMIS ──
async function openFriendsModal() {
  friendSearchResults = null;
  friendRemoveArmed = null;
  openModal("modal-friends");
  const box = document.getElementById("friends-content");
  if (!currentUser) {
    box.innerHTML = `<div class="guest-box"><p>Crée un compte pour ajouter tes amis et les défier.</p>
      <button class="auth-btn" style="font-size:14px;padding:11px;" onclick="closeModal('modal-friends');showScreen('auth')">Se connecter</button></div>`;
    return;
  }
  box.innerHTML = `<div class="duel-empty">Chargement…</div>`;
  await Promise.all([loadFriendships(), loadMyDuels()]);
  renderFriends();
  refreshSocialBadges();
}

function renderFriends() {
  const box = document.getElementById("friends-content");
  if (!box) return;
  const friends = friendships.filter(f => f.status === "accepted").map(f => ({ f, p: friendProfiles[otherId(f)] || {} }))
    .sort((a, b) => (a.p.pseudo || "").localeCompare(b.p.pseudo || "", "fr"));
  const inc = incomingRequests(), out = outgoingRequests();

  const results = friendSearchResults === null ? "" : (friendSearchResults.length
    ? `<div class="duel-list" style="margin-top:8px;">${friendSearchResults.map(p => {
        const rel = friendships.find(f => otherId(f) === p.id);
        const btn = rel ? `<span class="friend-tag">${rel.status === "accepted" ? "Ami" : "Demande en cours"}</span>`
          : `<button class="friend-btn" data-id="${esc(p.id)}" onclick="sendFriendRequest(this.dataset.id)">Ajouter</button>`;
        return `<div class="friend-row"><span class="duel-row-emoji">${esc(p.emoji || "👤")}</span>
          <span class="duel-row-main"><span class="duel-row-name">${esc(p.pseudo)}</span></span>${btn}</div>`;
      }).join("")}</div>`
    : `<div class="duel-empty">Aucun joueur trouvé avec ce pseudo.</div>`);

  box.innerHTML = `
    <div class="friend-add">
      <div class="edit-row">
        <input class="edit-input" id="friend-search-input" placeholder="Pseudo de ton ami" maxlength="30"
          onkeydown="if(event.key==='Enter')searchFriends()"/>
        <button class="edit-save" onclick="searchFriends()">Chercher</button>
      </div>
      ${results}
      <button class="profile-action-btn" style="margin-top:10px;" onclick="shareFriendInvite()">📨 Inviter un ami par lien</button>
    </div>

    ${inc.length ? `<div class="profile-section-title">Demandes reçues · ${inc.length}</div>
      <div class="duel-list">${inc.map(f => { const p = friendProfiles[f.requester] || {}; return `
        <div class="friend-row"><span class="duel-row-emoji">${esc(p.emoji || "👤")}</span>
          <span class="duel-row-main"><span class="duel-row-name">${esc(p.pseudo || "Joueur")}</span><span class="duel-row-status">veut être ton ami</span></span>
          <button class="friend-btn" data-id="${esc(f.id)}" onclick="acceptFriend(this.dataset.id)">Accepter</button>
          <button class="friend-btn ghost" data-id="${esc(f.id)}" onclick="removeFriendship(this.dataset.id)">Refuser</button></div>`; }).join("")}</div>` : ""}

    <div class="profile-section-title">Mes amis${friends.length ? " · " + friends.length : ""}</div>
    ${friends.length ? `<div class="duel-list">${friends.map(({ f, p }) => {
        const r = duelRecordAgainst(otherId(f));
        const played = r.win + r.lose + r.tie;
        return `<div class="friend-row">
          <span class="duel-row-emoji">${esc(p.emoji || "👤")}</span>
          <span class="duel-row-main"><span class="duel-row-name">${esc(p.pseudo || "Joueur")}</span>
            <span class="duel-row-status">Record ${num(p.best_score)} pts${played ? ` · ${r.win} V ${r.lose} D${r.tie ? " " + r.tie + " N" : ""}` : ""}</span></span>
          <button class="friend-btn" data-id="${esc(otherId(f))}" data-pseudo="${esc(p.pseudo || "")}" onclick="challengeFriend(this.dataset.id,this.dataset.pseudo)">⚔️ Défier</button>
          <button class="friend-btn ghost" data-id="${esc(f.id)}" onclick="armRemove(this.dataset.id)">${friendRemoveArmed === f.id ? "Confirmer" : "Retirer"}</button>
        </div>`; }).join("")}</div>`
      : `<div class="duel-empty">Tu n'as pas encore d'amis dans le jeu. Cherche-les par leur pseudo, ou envoie-leur ton lien d'invitation : ils arriveront directement dans ta liste.</div>`}

    ${out.length ? `<div class="profile-section-title">Demandes envoyées · ${out.length}</div>
      <div class="duel-list">${out.map(f => { const p = friendProfiles[f.addressee] || {}; return `
        <div class="friend-row"><span class="duel-row-emoji">${esc(p.emoji || "👤")}</span>
          <span class="duel-row-main"><span class="duel-row-name">${esc(p.pseudo || "Joueur")}</span><span class="duel-row-status">en attente de réponse</span></span>
          <button class="friend-btn ghost" data-id="${esc(f.id)}" onclick="removeFriendship(this.dataset.id)">Annuler</button></div>`; }).join("")}</div>` : ""}`;
}

// ── RECHERCHE ET DEMANDES ──
async function searchFriends() {
  const q = (document.getElementById("friend-search-input")?.value || "").trim();
  if (q.length < 2) { showToast("Tape au moins 2 lettres du pseudo"); return; }
  const pattern = q.replace(/[\\%_]/g, c => "\\" + c) + "%";
  const { data, error } = await sb.from("profiles").select("id, pseudo, emoji").ilike("pseudo", pattern)
    .neq("id", currentUser.id).limit(8);
  friendSearchResults = error ? [] : (data || []).filter(p => p.pseudo);
  renderFriends();
  const input = document.getElementById("friend-search-input");
  if (input) input.value = q;
}

async function sendFriendRequest(id) {
  const existing = friendships.find(f => otherId(f) === id);
  if (existing) {
    if (existing.status === "pending" && existing.addressee === currentUser.id) return acceptFriend(existing.id);
    return;
  }
  const { error } = await sb.from("friendships").insert({ requester: currentUser.id, addressee: id });
  if (error) { showToast("Demande impossible pour le moment"); return; }
  showToast("Demande d'ami envoyée");
  await loadFriendships();
  renderFriends();
}

async function acceptFriend(fid) {
  const { error } = await sb.from("friendships").update({ status: "accepted" }).eq("id", fid);
  if (error) { showToast("Impossible d'accepter pour le moment"); return; }
  showToast("Vous êtes maintenant amis !");
  await loadFriendships();
  renderFriends();
  refreshSocialBadges();
}

function armRemove(fid) {
  if (friendRemoveArmed === fid) { friendRemoveArmed = null; removeFriendship(fid); return; }
  friendRemoveArmed = fid;
  renderFriends();
}

async function removeFriendship(fid) {
  const { error } = await sb.from("friendships").delete().eq("id", fid);
  if (error) { showToast("Action impossible pour le moment"); return; }
  await loadFriendships();
  renderFriends();
  refreshSocialBadges();
}

function challengeFriend(id, pseudo) {
  closeModal("modal-friends");
  openModal("modal-duel");
  startCreateDuel({ id, pseudo });
}

// ── LIEN D'INVITATION ──
async function getInviteCode() {
  const { data } = await sb.from("friend_invites").select("code").eq("inviter", currentUser.id).limit(1);
  if (data && data[0]) return data[0].code;
  const c = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let code = "";
  for (let i = 0; i < 10; i++) code += c[Math.floor(Math.random() * c.length)];
  const { error } = await sb.from("friend_invites").insert({ code, inviter: currentUser.id });
  return error ? null : code;
}

async function shareFriendInvite() {
  const code = await getInviteCode();
  if (!code) { showToast("Lien indisponible pour le moment"); return; }
  const url = location.origin + location.pathname + "?invite=" + code;
  const text = `Rejoins-moi sur POP LETTERS, le jeu de lettres contre la montre ! En ouvrant ce lien, tu seras directement dans mes amis :\n${url}`;
  if (navigator.share) navigator.share({ title: "POP LETTERS", text }).catch(() => {});
  else { navigator.clipboard?.writeText(text); showToast("Lien d'invitation copié !"); }
}

// ── LIENS REÇUS (?invite=… ou ?duel=…) ──
(function readDeepLinks() {
  try {
    const params = new URLSearchParams(location.search);
    const inv = params.get("invite"), du = params.get("duel");
    if (inv && /^[A-Za-z0-9]{8,16}$/.test(inv)) localStorage.setItem("pl_pending_invite", inv);
    if (du && /^[A-Z0-9]{4,10}$/.test(du.toUpperCase())) localStorage.setItem("pl_pending_duel", du.toUpperCase());
    if (inv || du) history.replaceState(null, "", location.pathname);
  } catch (e) {}
})();

async function processDeepLinks() {
  if (!currentUser) return;
  let inv = null, du = null;
  try { inv = localStorage.getItem("pl_pending_invite"); du = localStorage.getItem("pl_pending_duel"); } catch (e) {}
  if (inv) {
    try { localStorage.removeItem("pl_pending_invite"); } catch (e) {}
    const { data, error } = await sb.rpc("accept_friend_invite", { p_code: inv });
    if (!error && data?.ok) showToast(`👥 Toi et ${data.pseudo || "ton ami"}, vous êtes maintenant amis !`);
  }
  if (du) {
    try { localStorage.removeItem("pl_pending_duel"); } catch (e) {}
    openModal("modal-duel");
    renderJoinDuel(du);
    lookupDuel();
  }
}

// Dès qu'un joueur est connecté (ouverture du jeu ou connexion) : liens reçus, pastilles et alertes
const _updateProfileUIBase = updateProfileUI;
let socialStartedFor = null;
updateProfileUI = function () {
  _updateProfileUIBase();
  if (currentUser && socialStartedFor !== currentUser.id) {
    socialStartedFor = currentUser.id;
    setTimeout(async () => { await processDeepLinks(); refreshSocialBadges(true); }, 1500);
  }
  if (!currentUser) { socialStartedFor = null; setNavBadge("duel", 0); setNavBadge("friends", 0); }
};
