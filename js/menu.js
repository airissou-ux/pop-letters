// ════════════════════════════════════════════════
//  POP LETTERS · menu.js
//  Menu « ••• » (Plus), amis, succès, paramètres
//  Chargé après auth.js et avant ui.js
// ════════════════════════════════════════════════

// ── MENU PLUS ──
const MORE_ITEMS = [
  { icon: "📊", label: "Statistiques",  modal: "modal-stats",   tag: "POP+" },
  { icon: "🕘", label: "Historique",    modal: "modal-history", tag: "POP+" },
  { icon: "🏆", label: "Succès",        modal: "modal-achievements", soon: true },
  { icon: "🥇", label: "Classements",   action: "openDailyModal()", sub: "POP du jour" },
  { icon: "📖", label: "Règles du jeu", action: "showTutorial(0)" },
  { icon: "⚙️", label: "Paramètres",    modal: "modal-settings" },
  { icon: "ℹ️", label: "À propos",      modal: "modal-about" },
];

function openMoreMenu() {
  renderMoreMenu();
  openModal("modal-more");
}

function renderMoreMenu() {
  const logged = !!currentUser;
  document.getElementById("more-hero-emoji").textContent  = logged ? (userProfile?.emoji || "🎯") : "👤";
  document.getElementById("more-hero-pseudo").textContent = logged ? (userProfile?.pseudo || "Choisir un pseudo") : "Non connecté";
  document.getElementById("more-hero-sub").textContent    = logged ? "Voir mon profil" : "Se connecter ou créer un compte";
  document.getElementById("more-list").innerHTML = MORE_ITEMS.map((it, i) => `
    <button class="more-item" onclick="moreItemClick(${i})">
      <span class="more-item-icon">${it.icon}</span>
      <span class="more-item-label">${it.label}${it.sub ? `<span class="more-item-sub">${it.sub}</span>` : ""}</span>
      ${it.tag ? `<span class="pop-tag">${it.tag}</span>` : ""}
      ${it.soon ? `<span class="soon-tag">Bientôt</span>` : ""}
      <span class="more-chev">›</span>
    </button>`).join("");
}

function moreItemClick(i) {
  const it = MORE_ITEMS[i];
  closeModal("modal-more");
  if (it.modal) openFromMenu(it.modal, true);
  else if (it.action) (new Function(it.action))();
}

// Ouvre une page du menu ; le profil sans compte renvoie vers la connexion
function openFromMenu(id, alreadyClosed) {
  if (!alreadyClosed) closeModal("modal-more");
  if (id === "modal-profile" && !currentUser) { showScreen("auth"); return; }
  if (id === "modal-settings") renderSettings();
  if (id === "modal-achievements") renderAchievements();
  openModal(id);
}

// ── AMIS (contenu complet à la livraison suivante) ──
function openFriendsModal() {
  document.getElementById("friends-content").innerHTML = `
    <div class="soon-box">
      <div class="soon-emoji">👥</div>
      <p><strong>Les amis arrivent très bientôt.</strong></p>
      <p>Tu pourras ajouter tes amis par leur pseudo ou par un lien d'invitation, suivre leurs scores et les défier en un geste.</p>
    </div>`;
  openModal("modal-friends");
}

// ── SUCCÈS (contenu complet à la livraison suivante) ──
function renderAchievements() {
  document.getElementById("achievements-content").innerHTML = `
    <div class="soon-box">
      <div class="soon-emoji">🏆</div>
      <p><strong>Les succès arrivent très bientôt.</strong></p>
      <p>Figures, super bonus, séries de jours, vocabulaire, POP du jour et duels : chaque exploit sera récompensé.</p>
    </div>`;
}

// ── PARAMÈTRES ──
function renderSettings() {
  const calm = document.getElementById("set-calm");
  if (calm) calm.checked = document.body.classList.contains("calm");
  const acc = document.getElementById("settings-account");
  if (acc) acc.style.display = currentUser ? "" : "none";
  document.getElementById("delete-confirm")?.classList.remove("show");
}

function setCalm(on) {
  document.body.classList.toggle("calm", !!on);
  try { localStorage.setItem("pl_calm", on ? "1" : "0"); } catch (e) {}
}

// Réglage « effets réduits » mémorisé sur l'appareil
(function () {
  try { if (localStorage.getItem("pl_calm") === "1") document.addEventListener("DOMContentLoaded", () => document.body.classList.add("calm")); } catch (e) {}
})();

// ── PASTILLES DE LA BARRE (alimentées par les amis et le duel à la livraison suivante) ──
function setNavBadge(name, count) {
  document.querySelectorAll(`.nav-badge[data-badge="${name}"]`).forEach(el => {
    el.textContent = count > 9 ? "9+" : (count || "");
    el.classList.toggle("on", count > 0);
  });
}
