// ════════════════════════════════════════════════
//  POP LETTERS · academy.js
//  Académie : module d'apprentissage pas à pas
//  Chargé après duel.js et avant ui.js
// ════════════════════════════════════════════════
//
//  Un chapitre est une suite d'étapes :
//   · fiche    : carte explicative plein écran
//   · exercice : vraie grille de jeu, figée (aucune lettre ne tombe),
//                avec un bandeau « coach » à la place de la barre du bas.
//  Un exercice se déroule en phases ; chaque phase attend un geste :
//   sel   : la sélection en cours forme ce mot
//   clear : le joueur appuie sur ✕
//   valid : le joueur valide ce mot
//   dup   : le joueur valide ce mot une seconde fois (perte d'une vie)
//   empty : la grille est entièrement vidée
//  Grilles : 20 caractères, « . » pour une case vide.

let isAcademyMode = false;
const ACA = { ch: null, step: 0, phase: 0, solved: false, clueShown: false };

// Typographie française : espaces insécables dans les guillemets et devant ! ? : ;
// (évite qu'un « » » ou un « ! » se retrouve seul en début de ligne)
function acaTypo(html) {
  return String(html)
    .replace(/« /g, "«\u00A0").replace(/ »/g, "\u00A0»")
    .replace(/ ([!?:;])/g, "\u00A0$1")
    .replace(/(\d) (?=[A-Za-zÀ-ÿ])/g, "$1\u00A0");
}
function acaToast(msg) { showToast(acaTypo(msg)); }

const ACA_CHAPTERS = [
  {
    id: 1, icon: "👋", title: "Bienvenue", sub: "Pourquoi jouer à POP LETTERS",
    steps: [
      { t: "fiche", icon: "🦉", title: "Bienvenue à l'Académie",
        html: `POP LETTERS a été pensé pour tous les passionnés de la langue française et des jeux de mots.<br><br>On y fait travailler ses <strong>méninges</strong> en s'amusant, tout en révisant son <strong>vocabulaire</strong>, son <strong>orthographe</strong> et ses <strong>conjugaisons</strong>.` },
      { t: "fiche", icon: "🎯", title: "Ce que tu vas apprendre",
        html: `Les gestes de base, l'art d'<strong>allonger ses mots</strong>, les astuces pour placer les <strong>lettres rares</strong> et les bonnes associations de lettres.<br><br>Pour finir, une <strong>partie accompagnée</strong> pour tout mettre en pratique.` },
      { t: "fiche", icon: "⏸️", title: "Prends ton temps",
        html: `À l'Académie, <strong>aucune lettre ne tombe</strong> tant que tu n'as pas réussi l'exercice.<br><br>Si tu bloques, le bouton <strong>💡 Indice</strong> te montre la lettre suivante.`,
        btn: "C'est parti" },
    ],
  },
  {
    id: 2, icon: "👆", title: "Premiers pas", sub: "Former, corriger, valider",
    steps: [
      { t: "ex", grid: "..PEV..F...L.U..GA..",
        phases: [
          { task: `Touche les lettres <b>P, L, A, G, E</b> dans cet ordre pour écrire <b>PLAGE</b>.`, sel: "PLAGE" },
          { task: `Le mot passe au vert : il existe dans le dictionnaire. Appuie sur <b>VALIDER</b>.`, valid: "PLAGE" },
        ],
        ok: `Bravo ! <b>PLAGE</b> rapporte 5 points : chaque lettre vaut 1 point.`, focus: ".hd-score" },
      { t: "ex", grid: ".OBGI.E..TU...SR....",
        phases: [
          { task: `Écris maintenant le mot <b>TIGRES</b>.`, sel: "TIGRES" },
          { task: `Touche à nouveau le <b>S</b> pour le retirer : seule la dernière lettre peut l'être.`, sel: "TIGRE" },
          { task: `Pour tout effacer d'un coup, appuie sur <b>✕</b>.`, clear: true },
          { task: `Écris de nouveau <b>TIGRES</b>, puis valide.`, valid: "TIGRES" },
        ],
        ok: `Bien joué ! <b>TIGRES</b> rapporte 6 points et se range dans l'onglet <b>6 L</b>.`, focus: ".word-panel" },
      { t: "fiche", icon: "🏆", title: "Le score",
        html: `Chaque lettre vaut <strong>1 point</strong>. Les mots longs rapportent en plus un bonus, ajouté en fin de partie :<br><br>6 L <strong>+1</strong> · 7 L <strong>+2</strong> · 8 L <strong>+3</strong><br>9 L <strong>+5</strong> · 10 L et plus <strong>+10</strong>` },
      { t: "ex", grid: ".R...TA..I.NES.....G",
        phases: [
          { task: `Et si tu validais <b>TIGRES</b> une seconde fois ? Essaie, pour voir.`, dup: "TIGRES" },
        ],
        ok: `Tu perds une vie : un mot ne compte qu'une fois par partie. Ici, on te la rend !`, focus: "#mistakes", restoreLives: true },
      { t: "fiche", icon: "⏱", title: "Le temps",
        html: `En partie, une nouvelle lettre apparaît à intervalle régulier : toutes les <strong>5 secondes</strong> en Prudent, jusqu'à toutes les <strong>2 secondes</strong> en Rapide.<br><br>Si la grille se remplit, ou si tu perds tes <strong>3 vies</strong>, la partie s'arrête.` },
      { t: "fiche", icon: "💥", title: "Le super bonus",
        html: `Si tu parviens à <strong>vider entièrement la grille</strong>, tu gagnes un super bonus de <strong>100 points</strong>.<br><br>À toi de jouer !` },
      { t: "ex", grid: "RJIRF..U.N.E...A..DL",
        phases: [
          { task: `Vide toute la grille avec deux mots : un coin de verdure, et ce qu'on y cueille.`, empty: true, hint: ["JARDIN", "FLEUR"] },
        ],
        ok: `Super bonus ! La grille est vide : <b>+100 points</b>.`, focus: ".hd-score" },
    ],
  },
  {
    id: 3, icon: "📏", title: "Allonger ses mots", sub: "La force des conjugaisons",
    steps: [
      { t: "fiche", icon: "📏", title: "Plus long, plus fort",
        html: `Un mot de 5 lettres rapporte 5 points. Un mot de 10 lettres en rapporte <strong>20</strong> avec son bonus, et libère deux fois plus de cases.<br><br>Le meilleur filon pour allonger ses mots ? <strong>La conjugaison.</strong>` },
      { t: "ex", grid: "R.ETHB...AF....U.N.C",
        phases: [
          { task: `Commence par repérer l'<b>infinitif</b> : un verbe de 7 lettres se cache dans la grille.`, valid: "CHANTER",
            clue: `Un verbe de 7 lettres : ce que font le rossignol au printemps et la chorale le dimanche.` },
        ],
        ok: `<b>CHANTER</b>, 7 lettres. Voyons jusqu'où ce verbe peut nous mener…` },
      { t: "ex", grid: "..NONRUT.A.CH..L..ES",
        phases: [
          { task: `Conjugue-le au <b>futur</b>, avec « nous » : un mot de 10 lettres.`, valid: "CHANTERONS" },
        ],
        ok: `<b>CHANTERONS</b>, 10 lettres : avec le bonus, le cap des 20 points est franchi !` },
      { t: "ex", grid: "..TENH.E.ARB.UNIC.AT",
        phases: [
          { task: `Plus long encore : le <b>conditionnel</b>, avec « ils ».`, valid: "CHANTERAIENT" },
        ],
        ok: `<b>CHANTERAIENT</b>, 12 lettres ! Le conditionnel donne souvent les mots les plus longs.` },
      { t: "ex", grid: "AASC.IE.HTSSN.L..O.N",
        phases: [
          { task: `Le coup de maître : l'<b>imparfait du subjonctif</b>, avec « que nous ».`, valid: "CHANTASSIONS" },
        ],
        ok: `<b>CHANTASSIONS</b>, 12 lettres. Peu de joueurs y pensent !` },
      { t: "fiche", icon: "🧠", title: "Le réflexe conjugaison",
        html: `Dès que tu repères un verbe en <strong>-ER</strong>, regarde s'il reste de quoi le conjuguer :<div class="aca-memo">
          <div><span>Futur</span><b>-ERAS · -ERONS · -ERONT</b></div>
          <div><span>Conditionnel</span><b>-ERAIT · -ERIONS · -ERAIENT</b></div>
          <div><span>Imparfait du subjonctif</span><b>-ASSE · -ASSIONS · -ASSIEZ</b></div></div>` },
      { t: "fiche", icon: "➕", title: "Les petites rallonges",
        html: `Pense aussi au <strong>E</strong> du féminin et au <strong>S</strong> du pluriel :<br><br>VERT devient <strong>VERTE</strong>, puis <strong>VERTES</strong>.<br>Un mot de 4 lettres, refusé, devient un mot de 6 lettres !` },
      { t: "ex", grid: ".U.E.VP..OT..SE...R.",
        phases: [
          { task: `Trouve une <b>couleur</b> au féminin pluriel : un mot de 6 lettres.`, valid: "VERTES",
            clue: `La couleur des prairies, à accorder avec « des feuilles ».` },
        ],
        ok: `<b>VERTES</b> : 6 lettres au lieu de 4. Chaque lettre compte !` },
      { t: "fiche", icon: "🃏", title: "Les figures",
        html: `Varie les longueurs pour décrocher des <strong>figures</strong> :<br><br><strong>Quarte</strong> (5, 6, 7 et 8 L) +25<br><strong>Quinte</strong> (avec 9 L) +50<br><strong>Quinte flush</strong> (avec 10 L) +75` },
    ],
  },
  { id: 4, icon: "💎", title: "Les grosses lettres", sub: "W, K, J, Q, X, Y, Z", soon: true },
  { id: 5, icon: "🤝", title: "Les bonnes associations", sub: "Le H, les lettres jumelles", soon: true },
  { id: 6, icon: "🎯", title: "Partie accompagnée", sub: "Le jeu en vrai, avec un coach", soon: true },
];

// ── PROGRESSION (enregistrée sur l'appareil) ──
function acaProgress() {
  try { return JSON.parse(localStorage.getItem("pl_academy") || "{}").done || []; } catch (e) { return []; }
}
function acaMarkDone(id) {
  const done = acaProgress();
  if (!done.includes(id)) done.push(id);
  try { localStorage.setItem("pl_academy", JSON.stringify({ done })); } catch (e) {}
}
function acaUnlocked(ch) {
  if (ch.soon) return false;
  if (ch.id === 1) return true;
  return acaProgress().includes(ch.id - 1);
}

// ── SOMMAIRE ──
function openAcademy() {
  renderAcademyHome();
  openModal("modal-academy");
}

function renderAcademyHome() {
  const done = acaProgress();
  const ready = ACA_CHAPTERS.filter(c => !c.soon).length;
  const nDone = ACA_CHAPTERS.filter(c => done.includes(c.id)).length;
  document.getElementById("academy-content").innerHTML = `
    <div class="aca-intro">Six chapitres pour apprendre, pas à pas, les réflexes des meilleurs joueurs.</div>
    <div class="aca-progress"><div class="aca-progress-bar" style="width:${Math.round(nDone / ACA_CHAPTERS.length * 100)}%"></div></div>
    <div class="aca-progress-lbl">${nDone} chapitre${nDone > 1 ? "s" : ""} terminé${nDone > 1 ? "s" : ""} sur ${ACA_CHAPTERS.length}</div>
    <div class="aca-list">${ACA_CHAPTERS.map(c => {
      const isDone = done.includes(c.id), open = acaUnlocked(c);
      const status = c.soon ? `<span class="soon-tag">Bientôt</span>`
        : isDone ? `<span class="aca-status done">✓ Revoir</span>`
        : open ? `<span class="aca-status go">Commencer</span>`
        : `<span class="aca-status lock">🔒</span>`;
      return `<button class="aca-row${open ? "" : " off"}${isDone ? " done" : ""}" ${open ? `onclick="startChapter(${c.id})"` : "disabled"}>
        <span class="aca-num">${c.id}</span>
        <span class="aca-row-icon">${c.icon}</span>
        <span class="aca-row-info"><span class="aca-row-title">${c.title}</span><span class="aca-row-sub">${c.sub}</span></span>
        ${status}</button>`;
    }).join("")}</div>
    ${ready < ACA_CHAPTERS.length ? `<div class="aca-foot">Un chapitre se débloque quand le précédent est terminé.</div>` : ""}`;
}

// ── DÉROULÉ D'UN CHAPITRE ──
function startChapter(id) {
  const ch = ACA_CHAPTERS.find(c => c.id === id);
  if (!ch || !acaUnlocked(ch)) return;
  closeModal("modal-academy");
  if (state.intervalId) { clearInterval(state.intervalId); clearTimeout(state.intervalId); }
  if (state.lastCardTimer) { clearTimeout(state.lastCardTimer); state.lastCardTimer = null; }
  isDailyMode = false; isDuelMode = false; duelId = null;
  isAcademyMode = true;
  ACA.ch = ch; ACA.step = 0;
  state.score = 0; state.wordList = []; state.mistakes = 0; state.superBonus = 0; state.activeTab = 0;
  state.selection = [];
  document.getElementById("game").classList.add("academy");
  acaRunStep();
}

function acaRunStep() {
  const step = ACA.ch.steps[ACA.step];
  if (!step) { acaChapterDone(); return; }
  if (step.t === "fiche") { acaShowFiche(step); return; }
  acaHideFiche();
  ACA.phase = 0; ACA.solved = false; ACA.clueShown = false;
  step._wordsBefore = { words: state.wordList.slice(), score: state.score, superBonus: state.superBonus || 0, mistakes: state.mistakes };
  acaLoadGrid(step.grid);
  acaRenderCoach();
}

function acaNext() {
  const step = ACA.ch.steps[ACA.step];
  if (step && step.restoreLives) { state.mistakes = 0; renderMistakes(); }
  ACA.step++;
  acaRunStep();
}

// Grille figée : on reprend le rendu du jeu, sans chrono
function acaLoadGrid(str) {
  const gridEl = document.getElementById("grid");
  gridEl.innerHTML = "";
  state.selection = [];
  state.grid = Array.from({ length: 20 }, (_, i) => emptyCell(i));
  const shown = [];
  for (let i = 0; i < 20; i++) {
    const ch = str[i];
    if (ch && ch !== ".") { state.grid[i].letter = ch; state.grid[i].revealed = true; shown.push(i); }
  }
  renderGame();
  document.getElementById("diff-icon").textContent = "🦉";
  document.getElementById("diff-name").textContent = "Académie";
  showScreen("game");
  setTimeout(() => shown.forEach(i => flipCard(i)), 50);
}

function acaPhase() { return ACA.ch?.steps[ACA.step]?.phases?.[ACA.phase] || null; }
function acaCurrentWord() { return state.selection.map(id => state.grid[id]?.letter || "").join(""); }

function acaAdvance() {
  const step = ACA.ch.steps[ACA.step];
  ACA.phase++;
  ACA.clueShown = false;
  if (ACA.phase >= step.phases.length) {
    ACA.solved = true;
    if (step.focus) acaFocus(step.focus);
  }
  acaRenderCoach();
}

// ── BANDEAU COACH ──
function acaRenderCoach() {
  const step = ACA.ch.steps[ACA.step];
  const exList = ACA.ch.steps.filter(s => s.t === "ex");
  const exNum = exList.indexOf(step) + 1;
  const coach = document.getElementById("aca-coach");
  coach.classList.toggle("solved", ACA.solved);
  document.getElementById("aca-step").innerHTML = `<span>Exercice ${exNum} sur ${exList.length}</span><button class="aca-quit" onclick="acaQuit()">Quitter ✕</button>`;
  const ph = acaPhase();
  const text = ACA.solved ? step.ok
    : (ph.clue && ACA.clueShown) ? `<span class="aca-clue">💡 ${ph.clue}</span>` : ph.task;
  document.getElementById("aca-text").innerHTML = acaTypo(text);
  const btns = document.getElementById("aca-btns");
  if (ACA.solved) {
    btns.innerHTML = `<button class="aca-btn go" onclick="acaNext()">Continuer →</button>`;
  } else {
    // Avec une définition : le premier indice la donne, les suivants montrent les lettres
    const hintLbl = ph.clue && ACA.clueShown ? "🔤 Une lettre" : "💡 Indice";
    btns.innerHTML = `<button class="aca-btn" onclick="acaHint()">${hintLbl}</button>`
      + (ph.empty ? `<button class="aca-btn ghost" onclick="acaRestart()">↺ Recommencer</button>` : "");
  }
}

function acaFocus(sel) {
  const el = document.querySelector("#game " + sel);
  if (!el) return;
  el.classList.remove("aca-focus"); void el.offsetWidth;
  el.classList.add("aca-focus");
  setTimeout(() => el.classList.remove("aca-focus"), 3700);
}

function acaRestart() {
  const step = ACA.ch.steps[ACA.step];
  // Les mots trouvés pendant cet essai sont retirés de la liste
  const before = step._wordsBefore;
  if (before) { state.wordList = before.words.slice(); state.score = before.score; state.superBonus = before.superBonus; state.mistakes = before.mistakes; }
  ACA.phase = 0; ACA.solved = false; ACA.clueShown = false;
  acaLoadGrid(step.grid);
  acaRenderCoach();
}

function acaQuit() {
  isAcademyMode = false;
  acaHideFiche();
  document.getElementById("game").classList.remove("academy");
  state.selection = [];
  buildSplash();
  showScreen("splash");
  openAcademy();
}

// ── INDICE : la prochaine lettre à toucher clignote ──
function acaHintWord(ph) {
  if (ph.empty) {
    const list = Array.isArray(ph.hint) ? ph.hint : [];
    return list.find(w => !state.wordList.includes(w)) || null;
  }
  return ph.valid || ph.sel || ph.dup || null;
}

function acaHint() {
  const ph = acaPhase();
  if (!ph) return;
  if (ph.clue && !ACA.clueShown) { ACA.clueShown = true; acaRenderCoach(); return; }
  if (ph.clear) { acaPulse(document.getElementById("btn-clear")); return; }
  const cur = acaCurrentWord();
  // Phase « retirer la dernière lettre »
  if (ph.sel && cur.length > ph.sel.length && cur.startsWith(ph.sel)) {
    acaPulse(document.getElementById("grid").children[state.selection[state.selection.length - 1]]);
    return;
  }
  const target = acaHintWord(ph);
  if (!target) return;
  if (cur.length && !target.startsWith(cur)) {
    acaToast("Efface avec ✕, puis suis les lettres qui clignotent");
    acaPulse(document.getElementById("btn-clear"));
    return;
  }
  if (cur === target) { acaPulse(document.getElementById("btn-validate")); return; }
  const need = target[cur.length];
  const idx = state.grid.findIndex(c => c.revealed && !c.gone && !c.selected && c.letter === need);
  if (idx >= 0) acaPulse(document.getElementById("grid").children[idx]);
}

function acaPulse(el) {
  if (!el) return;
  el.classList.remove("aca-hint"); void el.offsetWidth;
  el.classList.add("aca-hint");
  setTimeout(() => el.classList.remove("aca-hint"), 2600);
}

// ── CROCHETS appelés par le moteur du jeu (app.js) ──
function academyOnSelect() {
  if (ACA.solved) return;
  const ph = acaPhase();
  if (ph && ph.sel && acaCurrentWord() === ph.sel) acaAdvance();
}

function academyOnClear() {
  if (ACA.solved) return;
  const ph = acaPhase();
  if (ph && ph.clear) acaAdvance();
}

// Avant validation d'un mot existant : true = on laisse le jeu le traiter
function academyBeforeValidate(word) {
  const ph = acaPhase();
  if (ACA.solved || !ph) { acaToast("Appuie sur « Continuer » pour la suite"); clearSelection(); return false; }
  if (ph.empty) return true;
  if (ph.valid === word || ph.dup === word) return true;
  acaToast(`« ${word} » existe bien, mais ce n'est pas le mot recherché ici`);
  clearSelection();
  return false;
}

function academyOnDuplicate(word) {
  const ph = acaPhase();
  if (ph && ph.dup === word) setTimeout(acaAdvance, 750);
}

function academyAfterValidate(word) {
  const ph = acaPhase();
  if (!ph) return;
  if (ph.valid === word) { acaAdvance(); return; }
  if (ph.empty) {
    if (state.grid.every(c => !c.revealed || c.gone)) setTimeout(acaAdvance, 600);
    else if (!acaCanStillWord()) {
      acaToast("Les lettres restantes ne forment plus de mot : recommence !");
    }
  }
}

// Reste-t-il au moins 5 lettres visibles ? (sinon l'exercice est bloqué)
function acaCanStillWord() {
  return state.grid.filter(c => c.revealed && !c.gone).length >= 5;
}

// ── FICHES ──
function acaShowFiche(step) {
  const fiches = ACA.ch.steps.filter(s => s.t === "fiche");
  const box = document.getElementById("aca-fiche");
  document.getElementById("aca-fiche-icon").textContent = step.icon || "🦉";
  document.getElementById("aca-fiche-title").textContent = acaTypo(step.title);
  document.getElementById("aca-fiche-text").innerHTML = acaTypo(step.html);
  document.getElementById("aca-fiche-kicker").textContent = `${ACA.ch.title} · ${ACA.step + 1} / ${ACA.ch.steps.length}`;
  document.getElementById("aca-fiche-next").textContent = (step.btn || "Suivant") + " →";
  document.getElementById("aca-fiche-next").onclick = acaNext;
  document.getElementById("aca-fiche-skip").textContent = "Quitter";
  document.getElementById("aca-fiche-skip").onclick = acaQuit;
  box.classList.remove("hidden");
}

function acaHideFiche() { document.getElementById("aca-fiche").classList.add("hidden"); }

function acaChapterDone() {
  const ch = ACA.ch;
  acaMarkDone(ch.id);
  const next = ACA_CHAPTERS.find(c => c.id === ch.id + 1);
  const hasEx = ch.steps.some(s => s.t === "ex");
  document.getElementById("aca-fiche-icon").textContent = "🎓";
  document.getElementById("aca-fiche-title").textContent = acaTypo("Chapitre réussi !");
  document.getElementById("aca-fiche-kicker").textContent = `Chapitre ${ch.id} · ${ch.title}`;
  document.getElementById("aca-fiche-text").innerHTML = acaTypo(
    `Tu as terminé le chapitre <strong>« ${ch.title} »</strong>.`
    + (hasEx ? `<br>Score de l'entraînement, bonus compris : <strong>${num(state.score + calcBonus(state.wordList).len)} points</strong>.` : "")
    + (next && next.soon ? `<br><br>Le chapitre suivant, <strong>« ${next.title} »</strong>, arrive très bientôt.` : ""));
  const nextBtn = document.getElementById("aca-fiche-next");
  const skip = document.getElementById("aca-fiche-skip");
  skip.textContent = "Sommaire";
  skip.onclick = acaQuit;
  if (next && !next.soon) {
    nextBtn.textContent = "Chapitre suivant →";
    nextBtn.onclick = () => { acaHideFiche(); startChapter(next.id); };
  } else {
    nextBtn.textContent = "Retour au jeu";
    nextBtn.onclick = () => { acaQuit(); closeModal("modal-academy"); };
  }
  document.getElementById("aca-fiche").classList.remove("hidden");
}
