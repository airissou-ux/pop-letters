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
// Petits mots jamais séparés du mot qui les suit (articles, prépositions, pronoms…)
const ACA_PETITS = "le|la|les|l'|un|une|des|du|de|à|au|aux|en|et|ou|ton|ta|tes|son|sa|ses|ce|cet|cette|ces|mon|ma|mes|leur|leurs|ne|se|y|tu|il|elle|on|que|qui|sur|par|pour|avec|dans|sans";
const ACA_PETITS_RE = new RegExp("(^|[\\s>(«\u00A0])(" + ACA_PETITS + ") (?=\\S)", "gi");

function acaTypo(html) {
  // Le texte seulement, jamais l'intérieur des balises HTML
  return String(html).split(/(<[^>]+>)/).map(part => {
    if (part.startsWith("<")) return part;
    let t = part
      .replace(/« /g, "«\u00A0").replace(/ »/g, "\u00A0»")
      .replace(/ ([!?:;])/g, "\u00A0$1")
      .replace(/(\d) (?=[A-Za-zÀ-ÿ])/g, "$1\u00A0")
      // Terminaisons (-ER, -EZ, -AUX…) : trait d'union insécable, jamais coupé de son suffixe
      .replace(/(^|[\s(>])-(?=[A-Z])/g, "$1\u2011");
    // Deux passages, pour les petits mots qui se suivent (« de la », « à la »…)
    t = t.replace(ACA_PETITS_RE, "$1$2\u00A0").replace(ACA_PETITS_RE, "$1$2\u00A0");
    return t;
  }).join("");
}
function acaToast(msg) { showToast(acaTypo(msg)); }

// Liste de mots en pastilles, comme dans la liste du jeu
// 4, 6 ou 8 pastilles : grille régulière (2 ou 3 par ligne), pour éviter une pastille orpheline
function acaWords(list) {
  const words = list.split(" ");
  const n = words.length;
  const cols = n === 4 ? 2 : n === 6 ? 3 : n === 8 ? 4 : 0;
  const grid = cols ? ` aca-words-grid" style="grid-template-columns:repeat(${cols},auto)` : "";
  return `<div class="aca-words${grid}">${words.map(w => `<span class="word-chip">${w}</span>`).join("")}</div>`;
}

// ── LEXIQUE DES GROSSES LETTRES (annexe) ──
const ACA_LEXIQUE = [
  { l: "W", base: "CLOWN(S) WAGON(S) TWIST(S) SWING(S) WATTS TWEED(S)",
    more: "CRAWL(S) WATER(S) WHIST(S) AWALE(S) TWEEN(S) WEDGE(S) WALIS WURMS WHARF DIWAN TWILL(S) WOLOF(S) WOMBAT(S)" },
  { l: "K", base: "KILOS KOALA(S) STEAK(S) VODKA(S) PUNKS SKIER",
    more: "KURDE(S) TREKS KEPIS SKATE(S) JOKER(S) KEFTA(S) FUNKS GEEKS KIFER GEEKER",
    note: "SKIER, KIFER et GEEKER se conjuguent à tous les temps." },
  { l: "J", base: "JOUER JUGER JAUNE(S) JAMBE(S) JOLIE(S) JANTE(S)",
    more: "JOLIS JAUNI(E.S) JOINS JOINT(E.S) JUIFS JUIVE(S) JOKER(S) JOKARI(S) JANVIER(S) JOINDRE JEUNER JOUIR JUBILER",
    note: "Les verbes en J se conjuguent : JOUERONS, JUGEAIENT…" },
  { l: "Q", base: "QUAND QUELS LAQUE(S) PIQUE(S) COQUE(S) MOQUE(S)",
    more: "QUANT NIQUE(S) MASQUE(S) PLAQUE(S) MARQUE(S)",
    note: "Pas de Q sans U : guette le prochain U." },
  { l: "X", base: "EXTRA(S) EXPERT(S) EXILER FIXER MIXER RELAX",
    more: "EXHUMER EXHALER EXISTER EXTERNE(S) EXPORT(S) EXCUSER EXULTER FAXER LUXER",
    note: "Pense aux pluriels en -AUX, -EUX et -EAUX : CHEVAUX, CHEVEUX, BATEAUX." },
  { l: "Y", base: "FOYER(S) NOYER PAYER BROYER FRAYER",
    more: "BRAYER ENVOYER OXYDER",
    note: "Il suffit souvent d'un A, d'un O ou d'un U à ses côtés." },
  { l: "Z", base: "ZONER ZESTE(S) ZEROS AZURER ZOUAVE(S)",
    note: "Tous les verbes conjugués avec « vous » se terminent en -EZ : JOUEZ, CHANTEZ, CHANTEREZ…" },
  { title: "Les coups doubles", base: "KIWIS WOKES WHISKY JOCKEY OXYDER QUARTZ",
    more: "KAWAS KAWIS HOCKEY" },
];

// Tous les mots de 5 lettres du dictionnaire du jeu, calculés une seule fois
const ACA_RARE = "WKJQXYZ";
let acaLexCache = null, acaLexTab = "W";
function acaLexWords() {
  if (acaLexCache) return acaLexCache;
  const out = { DBL: [] };
  for (const l of ACA_RARE) out[l] = [];
  for (const w of DICT) {
    if (w.length !== 5) continue;
    let n = 0;
    for (const l of ACA_RARE) if (w.includes(l)) { out[l].push(w); n++; }
    if (n >= 2) out.DBL.push(w);
  }
  for (const k in out) out[k].sort((a, b) => a.localeCompare(b, "fr"));
  return (acaLexCache = out);
}

// Dans le lexique, chaque mot ouvre sa définition dans le Wiktionnaire (nouvel onglet)
function lexLink(w) {
  const q = encodeURIComponent(w.replace(/\(.*\)/, "").toLowerCase());
  return `<a href="https://fr.wiktionary.org/w/index.php?search=${q}" target="_blank" rel="noopener">${w}</a>`;
}
function lexWords(list) {
  return `<div class="aca-words">${list.split(" ").map(w => `<span class="word-chip">${lexLink(w)}</span>`).join("")}</div>`;
}

function openLexique() {
  renderLexique();
  openModal("modal-lexique");
}

function lexTab(k) { acaLexTab = k; renderLexique(); document.querySelector("#modal-lexique .modal-sheet").scrollTop = 0; }

function renderLexique() {
  const all = acaLexWords();
  const k = acaLexTab;
  const cur = k === "DBL" ? ACA_LEXIQUE.find(x => x.title) : ACA_LEXIQUE.find(x => x.l === k);
  const tabs = [...ACA_RARE].map(l => `<button class="lex-tab${l === k ? " on" : ""}" onclick="lexTab('${l}')">${l}</button>`).join("")
    + `<button class="lex-tab wide${k === "DBL" ? " on" : ""}" onclick="lexTab('DBL')">Doubles</button>`;
  // Mots plus longs à retenir : ceux des listes choisies qui dépassent 5 lettres
  const longer = [cur.base, cur.more || ""].join(" ").split(" ").filter(w => w && w.replace(/\(.*\)/, "").length > 5).join(" ");
  let list = all[k];
  let verbsEz = [];
  if (k === "Z") { verbsEz = list.filter(w => w.endsWith("EZ")); list = list.filter(w => !w.endsWith("EZ")); }
  const chips = arr => `<div class="lex-all">${arr.map(w => lexLink(w)).join("")}</div>`;
  const total = all[k].length;
  document.getElementById("lexique-content").innerHTML = acaTypo(`
    <div class="aca-intro">Pour chaque lettre rare, les mots essentiels, puis <strong>tous les mots de 5 lettres</strong> acceptés par le jeu. Touche un mot pour découvrir son sens dans le <strong>Wiktionnaire</strong>.</div>
    <div class="lex-tabs">${tabs}</div>
    <div class="lex-block">
      <div class="lex-head">${k === "DBL" ? `<span class="lex-title">Les coups doubles</span>` : `<span class="aca-tile">${k}</span>`}</div>
      <div class="lex-lbl">Les essentiels</div>${lexWords(cur.base)}
      ${cur.note ? `<div class="aca-note">${cur.note}</div>` : ""}
      ${longer && k !== "DBL" ? `<div class="lex-lbl">Plus longs, à retenir</div>${lexWords(longer)}` : ""}
      ${k === "DBL" ? `<div class="lex-lbl">Plus longs, à retenir</div>${lexWords("WHISKY JOCKEY HOCKEY OXYDER QUARTZ")}` : ""}
    </div>
    <div class="lex-block">
      <div class="lex-lbl" style="margin-top:0">${k === "DBL" ? "Mots de 5 lettres avec deux lettres rares" : "Tous les mots de 5 lettres"} · ${total}</div>
      ${chips(list)}
      ${verbsEz.length ? `<button class="lex-more" onclick="this.nextElementSibling.classList.toggle('hidden');this.classList.toggle('open')">Et ${verbsEz.length} verbes conjugués avec « vous » (-EZ)</button><div class="hidden">${chips(verbsEz)}</div>` : ""}
      <div class="aca-note">Le dictionnaire du jeu compte aussi des mots rares ou techniques : tous sont acceptés.</div>
    </div>`);
}

const ACA_CHAPTERS = [
  {
    id: 1, icon: "👋", title: "Bienvenue", sub: "Pourquoi jouer à POP LETTERS",
    steps: [
      { t: "fiche", icon: "🦉", title: "Bienvenue à l'Académie",
        html: `POP LETTERS a été pensé pour tous<br>les passionnés de la langue française<br>et des jeux de lettres.<br><br>On y fait travailler ses <strong>méninges</strong> en s'amusant,<br>tout en révisant son <strong>vocabulaire</strong>,<br>son <strong>orthographe</strong> et ses <strong>conjugaisons</strong>.` },
      { t: "fiche", icon: "🎯", title: "Ce que tu vas apprendre",
        html: `Les gestes de base, l'art d'<strong>allonger ses mots</strong>,<br>les astuces pour placer les <strong>lettres rares</strong><br>et les bonnes associations de lettres.<br><br>Pour finir, une <strong>partie accompagnée</strong><br>pour tout mettre en pratique.` },
      { t: "fiche", icon: "⏸️", title: "Prends ton temps",
        html: `À l'Académie, <strong>aucune lettre ne tombe</strong><br>tant que tu n'as pas réussi l'exercice.<br><br>Si tu bloques, le bouton <strong>💡 Indice</strong><br>te montre la lettre suivante.`,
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
        html: `Chaque lettre vaut <span class="tuto-pts">1 point</span>.<br>Les mots longs rapportent en plus un bonus,<br>ajouté en fin de partie :<br><br><strong>6 L</strong> <span class="tuto-pts">+1</span> · <strong>7 L</strong> <span class="tuto-pts">+2</span> · <strong>8 L</strong> <span class="tuto-pts">+3</span><br><strong>9 L</strong> <span class="tuto-pts">+5</span> · <strong>10 L et plus</strong> <span class="tuto-pts">+10</span>` },
      { t: "ex", grid: ".R...TA..I.NES.....G",
        phases: [
          { task: `Et si tu validais <b>TIGRES</b> une seconde fois ? Essaie, pour voir.`, dup: "TIGRES" },
        ],
        ok: `Tu perds une vie : un mot ne compte qu'une fois par partie. Ici, on te la rend !`, focus: "#mistakes", restoreLives: true },
      { t: "fiche", icon: "⏱", title: "Le temps",
        html: `En partie, une nouvelle lettre apparaît<br>à intervalle régulier :<br>toutes les <strong>5 secondes</strong> en Prudent,<br>jusqu'à toutes les <strong>2 secondes</strong> en Rapide.<br><br>Si la grille se remplit,<br>ou si tu perds tes <strong>3 vies</strong>, la partie s'arrête.` },
      { t: "fiche", icon: "💥", title: "Le super bonus",
        html: `Si tu parviens à <strong>vider entièrement la grille</strong>,<br>tu gagnes un super bonus de <span class="tuto-pts">100 points</span>.<br><br>À toi de jouer !` },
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
        html: `Un mot de 5 lettres rapporte <span class="tuto-pts">5 points</span>.<br>Un mot de 10 lettres en rapporte <span class="tuto-pts">20</span>,<br>avec son bonus, et libère<br>deux fois plus de cases.<br><br>Le meilleur filon pour allonger ses mots ?<br><strong>La conjugaison.</strong>` },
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
        html: `Dès que tu repères un verbe en <strong>-ER</strong>,<br>regarde s'il reste de quoi le conjuguer :<div class="aca-memo">
          <div><span>Futur</span><b>-ERAS · -ERONS · -ERONT</b></div>
          <div><span>Conditionnel</span><b>-ERAIT · -ERIONS · -ERAIENT</b></div>
          <div><span>Imparfait du subjonctif</span><b>-ASSE · -ASSIONS · -ASSIEZ</b></div></div>` },
      { t: "fiche", icon: "➕", title: "Les petites rallonges",
        html: `Pense aussi au <strong>E</strong> du féminin<br>et au <strong>S</strong> du pluriel :<br><br>VERT devient <strong>VERTE</strong>, puis <strong>VERTES</strong>.<br>Un mot de 4 lettres, refusé,<br>devient un mot de 6 lettres !` },
      { t: "ex", grid: ".U.E.VP..OT..SE...R.",
        phases: [
          { task: `Trouve une <b>couleur</b> au féminin pluriel : un mot de 6 lettres.`, valid: "VERTES",
            clue: `La couleur des prairies, à accorder avec « des feuilles ».` },
        ],
        ok: `<b>VERTES</b> : 6 lettres au lieu de 4. Chaque lettre compte !` },
      { t: "fiche", icon: "🃏", title: "Les figures",
        html: `Varie les longueurs<br>pour décrocher des <strong>figures</strong> :<br><br><strong>Quarte</strong> (5, 6, 7 et 8 L) <span class="tuto-pts">+25</span><br><strong>Quinte</strong> (de 5 à 9 L) <span class="tuto-pts">+50</span><br><strong>Quinte flush</strong> (de 6 à 10 L et plus) <span class="tuto-pts">+75</span>` },
    ],
  },
  {
    id: 4, icon: "💎", title: "Les grosses lettres", sub: "W, K, J, Q, X, Y, Z",
    steps: [
      { t: "fiche", icon: "💎", title: "Les grosses lettres",
        html: `W, K, J, Q, X, Y et Z : ce sont les lettres<br>qui valent le plus au Scrabble,<br>et les plus rares dans les mots courants.<br><br>Dans chaque série de 100 lettres,<br>chacune n'apparaît <strong>qu'une seule fois</strong>.<br>Une grosse lettre qu'on ne place pas<br>occupe une case pour de bon :<br>ta grille rétrécit.` },
      { t: "fiche", icon: "🎯", title: "Le réflexe",
        html: `Dès qu'une grosse lettre apparaît,<br><strong>débarrasse-t'en en priorité</strong>.<br><br>Pour y parvenir, rien ne vaut<br>quelques mots courts gardés en tête.<br>Voici les meilleurs, lettre par lettre,<br>en commençant par les plus difficiles.` },

      { t: "fiche", tile: "W", title: "Le W",
        html: `La plus difficile à placer.<br>Retiens ces quelques mots,<br>souvent venus d'outre‑Manche :${acaWords("CLOWN(S) WAGON(S) TWIST(S) SWING(S) WATTS TWEED(S)")}` },
      { t: "ex", grid: "N...WO.E.....IA...LC",
        phases: [ { task: `Place le <b>W</b> : un artiste de cirque au nez rouge.`, contains: "W", hint: "CLOWN" } ],
        ok: `Le <b>W</b> est placé : une case de retrouvée !` },

      { t: "fiche", tile: "K", title: "Le K",
        html: `Presque aussi rare que le W.<br>Retiens ces quelques mots :${acaWords("KILOS KOALA(S) STEAK(S) VODKA(S) PUNKS SKIER")}<div class="aca-note"><strong>SKIER</strong> se conjugue :<br>SKIONS, SKIERONS, SKIAIENT…</div>` },
      { t: "ex", grid: "S..UR..EAI....TS.NOK",
        phases: [ { task: `Place le <b>K</b> : un verbe de sport d'hiver, au futur avec « nous ».`, valid: "SKIERONS" } ],
        ok: `<b>SKIERONS</b> : le K s'en va, et avec 8 lettres !` },

      { t: "fiche", tile: "J", title: "Le J",
        html: `Plus facile qu'il n'y paraît.<br>Il se place dans des mots courants :${acaWords("JAUNE(S) JAMBE(S) JOLIE(S) JANTE(S)")}<div class="aca-note">Et surtout dans des verbes,<br>qui se conjuguent à loisir :</div>${acaWords("JOUER JUGER JOUIR")}<div class="aca-note">JOUERONS, JUGEAIENT, JOUIRAIENT…</div>` },
      { t: "ex", grid: ".R.U..NJTAO.E.S.EB.I",
        phases: [ { task: `Place le <b>J</b> : un verbe de loisir, au conditionnel avec « ils ».`, valid: "JOUERAIENT" } ],
        ok: `<b>JOUERAIENT</b> : 10 lettres, le bonus maximal !` },

      { t: "fiche", tile: "Q", title: "Le Q",
        html: `Le Q ne sort jamais sans son <strong>U</strong>.<br>S'il n'y en a pas sur la grille,<br>garde le Q dans un coin de ta tête<br>et guette le prochain U.<br><br>Les mots à retenir :${acaWords("QUAND QUELS LAQUE(S) PIQUE(S) COQUE(S) MOQUE(S)")}` },
      { t: "ex", grid: "IL.....A..MR...E..QP",
        phases: [
          { task: `Un <b>Q</b> est arrivé, sans <b>U</b> en vue. Patience : fais venir les lettres suivantes.`, feed: ["S", "U"] },
          { task: `Le <b>U</b> est là ! Place vite le Q, par exemple avec un mot du mémo.`, contains: "Q", hint: "PIQUE" },
        ],
        ok: `Bien joué : tu as su attendre le bon moment pour placer le <b>Q</b>.` },

      { t: "fiche", tile: "X", title: "Le X",
        html: `Il ouvre les mots en <strong>EX</strong> :${acaWords("EXTRA(S) EXPERT(S) EXILER")}<div class="aca-note">Et se glisse dans des verbes courts,<br>ou en fin de mot :</div>${acaWords("FIXER MIXER RELAX")}<div class="aca-note">Pense aussi aux pluriels en -AUX, -EUX<br>et -EAUX : CHEVAUX, CHEVEUX, BATEAUX.</div>` },
      { t: "ex", grid: ".X.E.OIR..M....T..U.",
        phases: [ { task: `Place le <b>X</b> : un verbe de 5 lettres, ce que fait le DJ entre deux morceaux.`, valid: "MIXER" } ],
        ok: `<b>MIXER</b> : le X n'encombre plus ta grille.` },

      { t: "fiche", tile: "Y", title: "Le Y",
        html: `Il se place facilement<br>dès qu'un <strong>A</strong>, un <strong>O</strong> ou un <strong>U</strong> l'accompagne :${acaWords("FOYER(S) NOYER PAYER BROYER FRAYER")}<div class="aca-note">Et <strong>ENVOYER</strong>, pour 7 lettres.</div>` },
      { t: "ex", grid: "..YR.ASP..I..E..O...",
        phases: [ { task: `Place le <b>Y</b> : un verbe de 5 lettres, ce que l'on fait à la caisse.`, valid: "PAYER" } ],
        ok: `<b>PAYER</b> : le Y est réglé !` },

      { t: "fiche", tile: "Z", title: "Le Z",
        html: `La plus facile des grosses lettres :<br>elle termine tous les verbes<br>conjugués avec <strong>« vous »</strong>,<br>comme JOUEZ ou CHANTEZ.<br><br>Et quelques mots à retenir :${acaWords("ZONER ZESTE(S) ZEROS AZURER ZOUAVE(S)")}` },
      { t: "ex", grid: "..AEO.Z.E.IR...NTHC.",
        phases: [ { task: `Place le <b>Z</b> : conjugue CHANTER au futur, avec « vous ».`, valid: "CHANTEREZ" } ],
        ok: `<b>CHANTEREZ</b> : 9 lettres grâce au Z !` },

      { t: "fiche", icon: "🎉", title: "Les coups doubles",
        html: `Certains mots contiennent<br>deux grosses lettres d'un coup,<br>et soulagent instantanément la grille :${acaWords("KIWIS WOKES WHISKY JOCKEY OXYDER QUARTZ")}` },
      { t: "ex", grid: ".TE.SW....KI......AI",
        phases: [ { task: `Coup double : un fruit vert et poilu, au pluriel.`, valid: "KIWIS" } ],
        ok: `<b>KIWIS</b> : le K et le W d'un seul coup !` },
      { t: "fiche", icon: "📚", title: "Le lexique complet",
        html: `Tous ces mots t'attendent<br>dans le <strong>Lexique des grosses lettres</strong>,<br>avec <strong>tous les mots de 5 lettres</strong> du jeu<br>qui contiennent une lettre rare.<br><br>Tu le retrouveras à tout moment<br>dans le menu <strong>•••</strong><br>et dans le sommaire de l'Académie.` },
    ],
  },
  {
    id: 5, icon: "🤝", title: "Les bonnes associations", sub: "Le H, les lettres jumelles",
    steps: [
      { t: "fiche", icon: "🤝", title: "Les bonnes associations",
        html: `Certaines lettres se placent mal<br>toutes seules, mais deviennent faciles<br>dès qu'elles trouvent leur <strong>partenaire</strong>.<br><br>Apprends à repérer ces duos :<br>ils te sortiront de bien des situations.` },

      { t: "fiche", tile: "H", title: "Le H",
        html: `Seul, le H se place dans quelques mots :${acaWords("HIBOU(X) HONTE(S) HALTE(S) HALLE(S) HUTTE(S)")}<div class="aca-note">Mais son meilleur allié, c'est le <strong>C</strong> :<br>avec <strong>CH</strong>, les mots se comptent par milliers,<br>où que le duo se trouve dans le mot.</div>${acaWords("CHIEN CHOSE CHAUD ROCHE BOUCHE MARCHE")}` },
      { t: "ex", grid: "...U.HN......O..ECIR",
        phases: [ { task: `Associe le <b>H</b> au <b>C</b> : un fidèle compagnon à quatre pattes.`, valid: "CHIEN" } ],
        ok: `<b>CHIEN</b> : le duo CH a encore frappé !` },

      { t: "fiche", icon: "🐴", title: "Deux H d'un coup",
        html: `Deux H sur la grille ?<br>Pense à <strong>HIHAN</strong>, le cri de l'âne,<br>qui les place d'un seul coup.<br><br>D'autres mots en contiennent deux :${acaWords("HACHE(S) HUCHE(S) HOCHER")}` },
      { t: "ex", grid: ".I.HH..TN....A..E..C",
        phases: [ { task: `Deux <b>H</b> sur la grille : place-les d'un coup avec le cri de l'âne.`, valid: "HIHAN" } ],
        ok: `<b>HIHAN</b> : deux H envolés, la grille respire.` },

      { t: "fiche", icon: "👯", title: "Les lettres jumelles",
        html: `Les lettres <strong>F, L, M, N, R, S et T</strong><br>vont souvent par deux dans les mots français.<br>Un exemple pour chacune :${acaWords("GRIFFE VILLE POMME BONNE TERRE CAISSE LETTRE")}<div class="aca-note">Si l'une d'elles arrive seule, pas de panique :<br>elle peut <strong>attendre sa jumelle</strong>.</div>` },
      { t: "ex", grid: ".....R.E.R..SU..OET.",
        phases: [ { task: `Repère la paire de <b>R</b> : notre planète.`, valid: "TERRE" } ],
        ok: `<b>TERRE</b> : la paire de R a trouvé sa place.` },
      { t: "ex", grid: "T..E.....AN.L...ER.I",
        phases: [
          { task: `Un seul <b>T</b> sur la grille : garde-le, sa jumelle n'est peut-être pas loin. Fais venir les lettres suivantes.`, feed: ["O", "T"] },
          { task: `Le second <b>T</b> est là ! Écris le mot de 6 lettres qu'on glisse dans une enveloppe.`, valid: "LETTRE" },
        ],
        ok: `<b>LETTRE</b> : tu as su attendre la jumelle du T.` },

      { t: "fiche", icon: "📝", title: "À retenir",
        html: `Le <strong>H</strong> aime le <strong>C</strong>.<br>Deux H ? Pense à <strong>HIHAN</strong> ou à <strong>HACHE</strong>.<br><br>Une lettre seule parmi F, L, M, N, R, S et T<br>peut attendre sa jumelle…<br>mais pas trop longtemps :<br>la grille se remplit vite !` },
    ],
  },
  {
    id: 6, icon: "🎯", title: "Partie accompagnée", sub: "Le jeu en vrai, avec un coach",
    steps: [
      { t: "fiche", icon: "🎯", title: "Partie accompagnée",
        html: `Place à une vraie partie,<br>au rythme <strong>Prudent</strong> :<br>une nouvelle lettre toutes les 5 secondes.<br><br>Ton coach veille :<br>quand une situation se présente,<br>il te glisse un conseil<br>dans le bandeau du bas.` },
      { t: "fiche", icon: "⏸️", title: "La pause",
        html: `Quand un conseil important apparaît,<br>la partie se met <strong>en pause</strong> d'elle-même.<br>Tu peux aussi l'arrêter à tout moment<br>avec le bouton <strong>⏸ Pause</strong>.<br><br>Pendant la pause, aucune lettre ne tombe,<br>mais tu peux continuer à former des mots.<br><br>Cette partie ne compte pas<br>dans tes statistiques.`,
        btn: "Lancer la partie" },
      { t: "live" },
    ],
  },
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
    <div class="aca-intro">Six chapitres pour apprendre, pas à pas,<br>les réflexes des meilleurs joueurs.</div>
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
    ${ready < ACA_CHAPTERS.length ? `<div class="aca-foot">Un chapitre se débloque quand le précédent est terminé.</div>` : ""}
    <button class="aca-lex-link" onclick="closeModal('modal-academy');openLexique()">📚 Lexique des grosses lettres</button>`;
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
  if (step.t === "live") { acaHideFiche(); startCoachGame(); return; }
  acaHideFiche();
  ACA.phase = 0; ACA.solved = false; ACA.clueShown = false; ACA.fed = 0;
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

// Le mot validé répond-il à la phase ? (mot exact, liste de mots, ou mot contenant une lettre)
function acaAccepts(ph, word) {
  if (!ph) return false;
  if (Array.isArray(ph.valid) ? ph.valid.includes(word) : ph.valid === word) return true;
  if (ph.contains && word.includes(ph.contains)) return true;
  return false;
}

function acaPhase() { return ACA.ch?.steps[ACA.step]?.phases?.[ACA.phase] || null; }
function acaCurrentWord() { return state.selection.map(id => state.grid[id]?.letter || "").join(""); }

function acaAdvance() {
  const step = ACA.ch.steps[ACA.step];
  ACA.phase++;
  ACA.clueShown = false; ACA.fed = 0;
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
    if (ph.feed) { btns.innerHTML = `<button class="aca-btn tall" onclick="acaFeed()">➕ Lettre<br>suivante</button>`; return; }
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
  ACA.phase = 0; ACA.solved = false; ACA.clueShown = false; ACA.fed = 0;
  acaLoadGrid(step.grid);
  acaRenderCoach();
}

// Fait apparaître la lettre suivante prévue par l'exercice, comme en partie
const ACA_FEED_ORDER = [13, 6, 17, 2, 9, 15, 4, 11, 19, 0, 8, 16, 3, 12, 5, 18, 1, 10, 14, 7];
function acaFeed() {
  const ph = acaPhase();
  if (!ph || !ph.feed || (ACA.fed || 0) >= ph.feed.length) return;
  const idx = ACA_FEED_ORDER.find(i => !state.grid[i].revealed || state.grid[i].gone);
  if (idx === undefined) return;
  state.grid[idx] = emptyCell(idx);
  state.grid[idx].letter = ph.feed[ACA.fed];
  state.grid[idx].revealed = true;
  ACA.fed = (ACA.fed || 0) + 1;
  renderGrid();
  flipCard(idx);
  renderProgDots();
  if (ACA.fed >= ph.feed.length) setTimeout(acaAdvance, 600);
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
  return ph.hint || (Array.isArray(ph.valid) ? ph.valid[0] : ph.valid) || ph.sel || ph.dup || null;
}

function acaHint() {
  const ph = acaPhase();
  if (!ph) return;
  if (ph.clue && !ACA.clueShown) { ACA.clueShown = true; acaRenderCoach(); return; }
  if (ph.feed) { acaPulse(document.querySelector("#aca-btns .aca-btn")); return; }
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
  if (acaAccepts(ph, word) || ph.dup === word) return true;
  if (ph.feed) { acaToast("Patience : fais d'abord venir les lettres suivantes"); clearSelection(); return false; }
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
  if (acaAccepts(ph, word)) { acaAdvance(); return; }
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
  const iconEl = document.getElementById("aca-fiche-icon");
  if (step.tile) iconEl.innerHTML = `<span class="aca-tile big">${step.tile}</span>`;
  else iconEl.textContent = step.icon || "🦉";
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
    `Tu as terminé le chapitre<br><strong>« ${ch.title} »</strong>.`
    + (hasEx ? `<br><br>Score de l'entraînement, bonus compris :<br><strong>${num(state.score + calcBonus(state.wordList).len)} points</strong>.` : "")
    + (next && next.soon ? `<br><br>Le chapitre suivant,<br><strong>« ${next.title} »</strong>, arrive très bientôt.` : ""));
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


// ════════════════════════════════════════════════
//  PARTIE ACCOMPAGNÉE (chapitre 6)
//  Une vraie partie au rythme Prudent ; le coach commente
//  l'arrivée des lettres et les mots validés.
// ════════════════════════════════════════════════
let isCoachMode = false;
const COACH = { seen: {}, rareAt: {}, lettersIn: 0, lastFullTip: -99, tipTimer: null };
const COACH_RARE_TIP = {
  W: `Un <b>W</b> ! Pense à CLOWN, WAGON, TWIST…`,
  K: `Un <b>K</b> ! Pense à KILOS, STEAK, SKIER…`,
  J: `Un <b>J</b> ! Pense à JOUER, JUGER, JAUNE… et à leurs conjugaisons.`,
  X: `Un <b>X</b> ! Pense à FIXER, MIXER, EXTRA…`,
  Y: `Un <b>Y</b> ! Associe-le à un A ou à un O : PAYER, NOYER, FOYER…`,
  Z: `Un <b>Z</b> ! Le plus simple : un verbe conjugué avec « vous », en -EZ.`,
};

function startCoachGame() {
  isDailyMode = false; isDuelMode = false; duelId = null;
  isAcademyMode = false;
  state.diffIdx = 0;
  state.deck = [];
  startGame();
  isCoachMode = true;
  COACH.seen = {}; COACH.rareAt = {}; COACH.lettersIn = 0; COACH.lastFullTip = -99;
  document.getElementById("game").classList.add("academy", "coach");
  coachSay(`Ton coach veille : joue normalement, il te prévient au bon moment.`);
  // Les cinq premières lettres sont déjà sur la grille
  setTimeout(() => { if (isCoachMode) coachScan(true); }, 400);
}

function coachVisible() { return state.grid.filter(c => c.revealed && !c.gone && c.letter); }

// Affiche un conseil ; « pause » met la partie en pause jusqu'à « Reprendre »
function coachSay(html, pause) {
  if (!isCoachMode) return;
  if (pause) coachPause();
  document.getElementById("aca-step").innerHTML = `<span>Partie accompagnée</span><button class="aca-quit" onclick="coachQuit()">Quitter ✕</button>`;
  COACH.lastTip = html;
  document.getElementById("aca-text").innerHTML = acaTypo(html);
  coachButtons();
}

function coachButtons() {
  document.getElementById("aca-coach").classList.toggle("solved", !!state.paused);
  document.getElementById("aca-btns").innerHTML = state.paused
    ? `<button class="aca-btn go" onclick="coachResume()">▶ Reprendre</button>`
    : `<button class="aca-btn" onclick="coachPause(true)">⏸ Pause</button>`;
}

function coachPause(manual) {
  if (state.paused) return;
  state.paused = true;
  if (state.intervalId) { clearTimeout(state.intervalId); clearInterval(state.intervalId); }
  if (state.lastCardTimer) { clearTimeout(state.lastCardTimer); state.lastCardTimer = null; }
  if (manual) document.getElementById("aca-text").innerHTML = acaTypo(`Partie en pause : prends le temps de réfléchir. Tu peux continuer à former des mots.`);
  coachButtons();
}

function coachResume() {
  if (!state.paused) return;
  state.paused = false;
  if (state.screen !== "game") return;
  if (state.grid.every(c => c.revealed)) {
    // Grille pleine : on laisse le délai du niveau pour valider un mot, comme en partie
    state.lastCardTimer = setTimeout(() => {
      if (state.grid.every(c => c.revealed || c.gone)) triggerGameOver("grid_full");
      else { state.lastCardTimer = null; state.restartInterval(); }
    }, DIFFICULTY[0].ms);
  } else if (state.restartInterval) state.restartInterval();
  // Le dernier conseil reste affiché : il sert encore pendant le jeu
  document.getElementById("aca-text").innerHTML = acaTypo(COACH.lastTip || `C'est reparti !`);
  coachButtons();
}

// Analyse de la grille après l'arrivée d'une lettre
function coachOnLetter(idx) {
  COACH.lettersIn++;
  const letter = state.grid[idx]?.letter;
  if (letter && "WKJQXYZ".includes(letter)) COACH.rareAt[idx] = COACH.lettersIn;
  coachScan(false, letter);
}

function coachScan(initial, newLetter) {
  const vis = coachVisible();
  const has = l => vis.some(c => c.letter === l);
  const count = l => vis.filter(c => c.letter === l).length;
  // 1. Une grosse lettre, la première fois qu'elle apparaît : conseil et pause
  for (const c of vis) {
    const L = c.letter;
    if (!"WKJQXYZ".includes(L) || COACH.seen[L]) continue;
    if (initial) COACH.rareAt[c.id] = 0;
    COACH.seen[L] = true;
    if (L === "Q") {
      if (has("U")) coachSay(`Un <b>Q</b> et un <b>U</b> : pense à QUAND, LAQUE, PIQUE…`, true);
      else { COACH.waitU = true; coachSay(`Un <b>Q</b>, mais pas de <b>U</b> en vue : garde-le de côté et guette le prochain U.`, true); }
    } else coachSay(COACH_RARE_TIP[L], true);
    return;
  }
  // 2. Le U attendu par le Q vient d'arriver
  if (COACH.waitU && newLetter === "U" && has("Q")) { COACH.waitU = false; coachSay(`Le <b>U</b> est arrivé : c'est le moment de placer ton <b>Q</b> !`); return; }
  // 3. Deux H d'un coup
  if (!COACH.seen.HH && count("H") >= 2) { COACH.seen.HH = true; coachSay(`Deux <b>H</b> sur la grille : pense à HIHAN ou à HACHE !`, true); return; }
  // 4. Le duo CH
  if (!COACH.seen.CH && has("C") && has("H")) { COACH.seen.CH = true; coachSay(`Un <b>C</b> et un <b>H</b> : le duo CH ouvre des milliers de mots (CHIEN, ROCHE…).`); return; }
  // 5. Une grosse lettre qui s'attarde
  for (const c of vis) {
    if (!"WKJQXYZ".includes(c.letter) || COACH.rareAt[c.id] === undefined) continue;
    const key = "late" + c.id + c.letter;
    if (!COACH.seen[key] && COACH.lettersIn - COACH.rareAt[c.id] >= 4) {
      COACH.seen[key] = true;
      coachSay(`Le <b>${c.letter}</b> occupe toujours une case : débarrasse-t'en en priorité !`);
      return;
    }
  }
  // 6. Grille presque pleine
  if (vis.length >= 16 && COACH.lettersIn - COACH.lastFullTip >= 6) {
    COACH.lastFullTip = COACH.lettersIn;
    coachSay(`Ta grille se remplit : place vite un mot, même court !`);
  }
}

// Après un mot validé : aurait-il pu être allongé avec les lettres de la grille ?
function coachOnWord(word) {
  // Les cases d'une grosse lettre placée ne sont plus suivies
  for (const id in COACH.rareAt) if (state.grid[id]?.gone) delete COACH.rareAt[id];
  const pool = {};
  for (const c of coachVisible()) pool[c.letter] = (pool[c.letter] || 0) + 1;
  let best = null;
  for (const w of DICT) {
    if (w.length <= word.length || (best && w.length <= best.length) || !w.startsWith(word)) continue;
    const need = {};
    let ok = true;
    for (const ch of w.slice(word.length)) { need[ch] = (need[ch] || 0) + 1; if (need[ch] > (pool[ch] || 0)) { ok = false; break; } }
    if (ok && !state.wordList.includes(w)) best = w;
  }
  if (best) coachSay(`Bien joué ! Mais <b>${word}</b> pouvait devenir <b>${best}</b> avec les lettres de la grille.`);
  else if (word.length >= 8) coachSay(`Superbe : <b>${word}</b>, ${word.length} lettres !`);
  else if (state.grid.every(c => !c.revealed || c.gone)) coachSay(`Super bonus : la grille est vide !`);
}

function coachQuit() {
  isCoachMode = false;
  state.paused = false;
  if (state.intervalId) { clearTimeout(state.intervalId); clearInterval(state.intervalId); }
  if (state.lastCardTimer) { clearTimeout(state.lastCardTimer); state.lastCardTimer = null; }
  document.getElementById("game").classList.remove("academy", "coach");
  acaQuit();
}

// Fin de la partie : diplôme de l'Académie
function coachOnGameOver() {
  isCoachMode = false;
  state.paused = false;
  document.getElementById("game").classList.remove("academy", "coach");
  acaMarkDone(6);
  const total = state.score; // déjà synchronisé avec le total affiché en fin de partie
  document.getElementById("aca-fiche-icon").textContent = "🎓";
  document.getElementById("aca-fiche-title").textContent = "Diplôme de l'Académie";
  document.getElementById("aca-fiche-kicker").textContent = "Chapitre 6 · Partie accompagnée";
  document.getElementById("aca-fiche-text").innerHTML = acaTypo(
    `Félicitations, tu as terminé l'Académie !<br>Score de ta partie : <strong>${num(total)} points</strong>,<br>avec ${state.wordList.length} mot${state.wordList.length > 1 ? "s" : ""}.`
    + `<br><br>Tu es prêt à jouer en <strong>Prudent</strong>,<br>puis à passer à <strong>Cool</strong><br>quand tu te sentiras à l'aise.<br><br>Le Lexique reste à ta disposition<br>dans le menu <strong>•••</strong>.`);
  const skip = document.getElementById("aca-fiche-skip");
  skip.textContent = "Sommaire";
  skip.onclick = () => { acaHideFiche(); buildSplash(); showScreen("splash"); openAcademy(); };
  const next = document.getElementById("aca-fiche-next");
  next.textContent = "Jouer en Prudent →";
  next.onclick = () => { acaHideFiche(); state.academySel = false; state.diffIdx = 0; isDailyMode = false; isDuelMode = false; state.deck = []; startGame(); };
  setTimeout(() => document.getElementById("aca-fiche").classList.remove("hidden"), 900);
}
