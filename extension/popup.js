import { trierRelire } from "./logic.js";
import { ecrireReglages, lireReglages, normaliser } from "./reglages.js";
import { lireVues, marquerVue } from "./vues.js";

/** @type {(id: string) => any} */
const $ = (id) => document.getElementById(id);
const GROUPES = [
  ["corriger", "À corriger"], ["repondre", "Commentaires à traiter"],
  ["merger", "Approuvées"], ["attente", "En attente de review"],
];
const AVIS = {
  approuve: ["a approuvé", "M3 8.5l3.2 3.2L13 4.8"],
  changements: ["demande des changements", "M4 4l8 8M12 4l-8 8"],
  commentaire: ["a commenté", "M2.5 3.5h11v7.5H7.5L4.5 13.5V11h-2z"],
  attente: ["n'a pas encore répondu", "M8 4.5V8l2.3 1.6M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0"],
};

let etat = null;
let onglet = null;
let reglages = normaliser();
let vues = new Set();

// Tout passe par textContent : un titre ou un commentaire ne peut pas injecter de HTML.
function el(balise, classe, ...enfants) {
  const n = document.createElement(balise);
  if (classe) n.className = classe;
  n.append(...enfants.filter((e) => e != null && e !== ""));
  return n;
}

function icone(trace) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", trace);
  svg.append(path);
  return svg;
}

function avatar({ nom, avatar: src }, taille = "") {
  const a = el("span", `avatar ${taille}`, nom[0].toUpperCase());
  a.setAttribute("aria-hidden", "true");
  if (src?.startsWith("https://avatars.githubusercontent.com/")) {
    const img = el("img");
    img.alt = "";
    img.onerror = () => img.remove(); // l'initiale reste visible dessous
    img.src = src;
    a.append(img);
  }
  return a;
}

function ilYA(date) {
  const min = Math.max(0, Math.floor((Date.now() - Date.parse(date)) / 60000));
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  if (min < 1440) return `il y a ${Math.floor(min / 60)} h`;
  return `il y a ${Math.floor(min / 1440)} j`;
}

function carte(pr, ...contenu) {
  const a = el("a", "pr", ...contenu);
  if (pr.url.startsWith("https://github.com/")) a.href = pr.url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}

function carteRelire(pr) {
  const infos = el("div", "infos", `${pr.ref} · ${pr.auteur.nom} · `,
    el("span", pr.retard ? "retard" : "", `demandée ${ilYA(pr.depuis)}`),
    pr.directe ? "" : " · via une équipe");
  if (pr.ajouts != null) {
    infos.append(" · ", el("span", "plus", `+${pr.ajouts}`), " ", el("span", "moins", `−${pr.retraits}`));
  }
  const titre = el("div", "titre", pr.titre);
  if (pr.retard) {
    const alerte = el("span", "alerte", icone("M8 2.2L14.6 13.6H1.4zM8 6.5v3.2M8 11.6v.1"));
    alerte.setAttribute("role", "img");
    alerte.setAttribute("aria-label", "En retard");
    alerte.title = `Demandée depuis au moins ${reglages.delai} jour${reglages.delai > 1 ? "s travaillés" : " travaillé"}`;
    titre.prepend(alerte);
  }
  const bouton = el("button", "icone vu", icone(pr.vue
    ? "M5.5 3L2.5 6l3 3M2.5 6h7a4 4 0 0 1 0 8H6"
    : "M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8M8 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4"));
  bouton.type = "button";
  bouton.title = pr.vue ? "Remettre à relire" : "Marquer comme vu";
  bouton.setAttribute("aria-label", `${bouton.title} : ${pr.titre}`);
  bouton.addEventListener("click", () => marquerVue(pr.cle, !pr.vue));
  return el("div", pr.vue ? "entree vue" : "entree",
    carte(pr, avatar(pr.auteur, "grand"), el("div", "corps", titre, infos)), bouton);
}

function carteMienne(pr) {
  const corps = el("div", "corps", el("div", "titre", pr.titre), el("div", "infos", pr.ref,
    pr.brouillon ? " · brouillon" : "",
    pr.fils ? ` · ${pr.fils} ${pr.fils > 1 ? "fils non résolus" : "fil non résolu"}` : ""));
  if (pr.avis.length) {
    corps.append(el("ul", "avis", ...pr.avis.map((v) => {
      const [phrase, trace] = AVIS[v.etat];
      const li = el("li", v.etat, avatar(v), v.nom, icone(trace));
      li.title = `${v.nom} ${phrase}`;
      li.setAttribute("aria-label", li.title);
      return li;
    })));
  }
  if (pr.dernier && (pr.statut === "corriger" || pr.statut === "repondre")) {
    corps.append(el("p", "dernier", el("b", "", pr.dernier.nom), ` ${ilYA(pr.dernier.date)} : ${pr.dernier.texte}`));
  }
  return carte(pr, corps);
}

const vide = (titre, texte) => el("p", "vide", el("b", "", titre), el("span", "", texte));

function afficher() {
  const msg = etat?.erreur ? `Lecture impossible : ${etat.erreur}` : etat?.avertissement;
  $("message").hidden = !msg;
  $("message").textContent = msg ?? "";
  const zone = $("contenu");
  if (etat?.v !== 4) {
    if (!msg) zone.replaceChildren(vide("Lecture de tes PR…", "Quelques secondes."));
    return;
  }

  const nbRelire = etat.aRelire.filter((pr) => !vues.has(pr.cle)).length;
  onglet ??= !nbRelire && etat.nbRetours ? "miennes" : "relire";
  for (const [id, n, action] of [["relire", etat.aRelire.length, nbRelire], ["miennes", etat.miennes.length, etat.nbRetours]]) {
    const t = $(`t-${id}`);
    t.setAttribute("aria-selected", String(id === onglet));
    t.tabIndex = id === onglet ? 0 : -1;
    const nb = t.querySelector(".nb");
    nb.textContent = String(action || n);
    nb.classList.toggle("action", action > 0);
    nb.title = action ? `${action} à traiter sur ${n}` : "";
  }
  zone.setAttribute("aria-labelledby", `t-${onglet}`);
  $("maj").textContent = `À jour à ${new Date(etat.maj).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;

  const defilement = zone.scrollTop;
  if (onglet === "relire") {
    const prs = trierRelire(etat.aRelire, reglages, new Date(), vues);
    const passees = prs.filter((pr) => pr.vue);
    zone.replaceChildren(...prs.filter((pr) => !pr.vue).map(carteRelire));
    if (!nbRelire) zone.append(vide("Rien à relire", passees.length ? "Tu as tout marqué comme vu." : "Personne n'attend ta review."));
    if (passees.length) zone.append(el("h2", "", `Vues (${passees.length})`), ...passees.map(carteRelire));
    zone.classList.toggle("avec-vues", passees.length > 0);
  } else if (!etat.miennes.length) {
    zone.replaceChildren(vide("Aucune PR ouverte", "Tes prochaines PR apparaîtront ici."));
  } else {
    zone.replaceChildren(...GROUPES.flatMap(([statut, nom]) => {
      const prs = etat.miennes.filter((p) => p.statut === statut);
      return prs.length ? [el("h2", "", `${nom} (${prs.length})`), ...prs.map(carteMienne)] : [];
    }));
  }
  zone.scrollTop = defilement;
}

function choisir(id) {
  onglet = id;
  $("contenu").scrollTop = 0;
  afficher();
  $(`t-${id}`).focus();
}

async function rafraichir() {
  $("rafraichir").disabled = true;
  await chrome.runtime.sendMessage("actualiser").catch(() => {});
  $("rafraichir").disabled = false;
}

$("t-relire").addEventListener("click", () => choisir("relire"));
$("t-miennes").addEventListener("click", () => choisir("miennes"));
document.querySelector("[role=tablist]").addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => {
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") choisir(onglet === "relire" ? "miennes" : "relire");
});
$("rafraichir").addEventListener("click", rafraichir);
$("reglages").addEventListener("click", () => chrome.runtime.openOptionsPage());
$("notifs").addEventListener("change", (e) => {
  reglages.notifs = e.target.checked;
  ecrireReglages(reglages);
});
chrome.storage.onChanged.addListener((c) => {
  if (c.reglages) reglages = normaliser(c.reglages.newValue);
  if (c.etat) etat = c.etat.newValue;
  if (c.vues) vues = new Set(/** @type {string[]} */ (c.vues.newValue));
  if (c.reglages || c.etat || c.vues) {
    const surBouton = document.activeElement?.classList.contains("vu");
    afficher();
    if (surBouton) ($("contenu").querySelector(".vu") ?? $("contenu")).focus(); // le clavier garde sa place
  }
});

reglages = await lireReglages();
vues = await lireVues();
etat = (await chrome.storage.local.get("etat")).etat;
$("notifs").checked = reglages.notifs;
afficher();
rafraichir();
