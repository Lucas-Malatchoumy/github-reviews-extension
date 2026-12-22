import { trierRelire } from "./logic.js";
import { ecrireReglages, lireReglages, normaliser } from "./reglages.js";
import { textes, traduire } from "./textes.js";
import { lireVues, marquerVue } from "./vues.js";

/** @type {(id: string) => any} */
const $ = (id) => document.getElementById(id);
const GROUPES = ["corriger", "repondre", "merger", "attente"];
const TRACES = {
  approuve: "M3 8.5l3.2 3.2L13 4.8",
  changements: "M4 4l8 8M12 4l-8 8",
  commentaire: "M2.5 3.5h11v7.5H7.5L4.5 13.5V11h-2z",
  attente: "M8 4.5V8l2.3 1.6M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0",
};

let etat = null;
let onglet = null;
let reglages = normaliser();
let vues = new Set();
let t = textes(reglages.langue);

// Everything goes through textContent: a title or a comment cannot inject HTML.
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
    img.onerror = () => img.remove(); // the initial stays visible underneath
    img.src = src;
    a.append(img);
  }
  return a;
}

function ilYA(date) {
  const min = Math.max(0, Math.floor((Date.now() - Date.parse(date)) / 60000));
  if (min < 1) return t.ilYA.instant;
  if (min < 60) return t.ilYA.min(min);
  if (min < 1440) return t.ilYA.h(Math.floor(min / 60));
  return t.ilYA.j(Math.floor(min / 1440));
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
    el("span", pr.retard ? "retard" : "", t.demandee(ilYA(pr.depuis))),
    pr.directe ? "" : ` · ${t.viaEquipe}`);
  if (pr.ajouts != null) {
    infos.append(" · ", el("span", "plus", `+${pr.ajouts}`), " ", el("span", "moins", `−${pr.retraits}`));
  }
  const titre = el("div", "titre", pr.titre);
  if (pr.retard) {
    const alerte = el("span", "alerte", icone("M8 2.2L14.6 13.6H1.4zM8 6.5v3.2M8 11.6v.1"));
    alerte.setAttribute("role", "img");
    alerte.setAttribute("aria-label", t.enRetard);
    alerte.title = t.demandeeDepuis(reglages.delai);
    titre.prepend(alerte);
  }
  const bouton = el("button", "icone vu", icone(pr.vue
    ? "M5.5 3L2.5 6l3 3M2.5 6h7a4 4 0 0 1 0 8H6"
    : "M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8M8 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4"));
  bouton.type = "button";
  bouton.title = pr.vue ? t.remettre : t.marquerVu;
  bouton.setAttribute("aria-label", t.pour(bouton.title, pr.titre));
  bouton.addEventListener("click", () => marquerVue(pr.cle, !pr.vue));
  return el("div", pr.vue ? "entree vue" : "entree",
    carte(pr, avatar(pr.auteur, "grand"), el("div", "corps", titre, infos)), bouton);
}

function carteMienne(pr) {
  const corps = el("div", "corps", el("div", "titre", pr.titre), el("div", "infos", pr.ref,
    pr.brouillon ? ` · ${t.brouillon}` : "",
    pr.fils ? ` · ${t.fils(pr.fils)}` : ""));
  if (pr.avis.length) {
    corps.append(el("ul", "avis", ...pr.avis.map((v) => {
      const li = el("li", v.etat, avatar(v), v.nom, icone(TRACES[v.etat]));
      li.title = t.avis[v.etat](v.nom);
      li.setAttribute("aria-label", li.title);
      return li;
    })));
  }
  if (pr.dernier && (pr.statut === "corriger" || pr.statut === "repondre")) {
    corps.append(el("p", "dernier", el("b", "", pr.dernier.nom), t.dernier(ilYA(pr.dernier.date), pr.dernier.texte)));
  }
  return carte(pr, corps);
}

const vide = ([titre, texte]) => el("p", "vide", el("b", "", titre), el("span", "", texte));

function afficher() {
  const msg = etat?.erreur ? t.impossible(t.erreurs[etat.erreur] ?? etat.erreur)
    : etat?.avertissement && t.incomplete(etat.avertissement);
  $("message").hidden = !msg;
  $("message").textContent = msg ?? "";
  const zone = $("contenu");
  if (etat?.v !== 4) {
    if (!msg) zone.replaceChildren(vide(t.lecture));
    return;
  }

  const nbRelire = etat.aRelire.filter((pr) => !vues.has(pr.cle)).length;
  onglet ??= !nbRelire && etat.nbRetours ? "miennes" : "relire";
  for (const [id, n, action] of [["relire", etat.aRelire.length, nbRelire], ["miennes", etat.miennes.length, etat.nbRetours]]) {
    const bouton = $(`t-${id}`);
    bouton.setAttribute("aria-selected", String(id === onglet));
    bouton.tabIndex = id === onglet ? 0 : -1;
    const nb = bouton.querySelector(".nb");
    nb.textContent = String(action || n);
    nb.classList.toggle("action", action > 0);
    nb.title = action ? t.aTraiter(action, n) : "";
  }
  zone.setAttribute("aria-labelledby", `t-${onglet}`);
  $("maj").textContent = t.maj(new Date(etat.maj).toLocaleTimeString(t.lang, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }));

  const defilement = zone.scrollTop;
  if (onglet === "relire") {
    const prs = trierRelire(etat.aRelire, reglages, new Date(), vues);
    const passees = prs.filter((pr) => pr.vue);
    zone.replaceChildren(...prs.filter((pr) => !pr.vue).map(carteRelire));
    if (!nbRelire) zone.append(vide([t.rienARelire, passees.length ? t.toutVu : t.personneNAttend]));
    if (passees.length) zone.append(el("h2", "", `${t.vues} (${passees.length})`), ...passees.map(carteRelire));
    zone.classList.toggle("avec-vues", passees.length > 0);
  } else if (!etat.miennes.length) {
    zone.replaceChildren(vide(t.aucunePr));
  } else {
    zone.replaceChildren(...GROUPES.flatMap((statut) => {
      const prs = etat.miennes.filter((p) => p.statut === statut);
      return prs.length ? [el("h2", "", `${t[statut]} (${prs.length})`), ...prs.map(carteMienne)] : [];
    }));
  }
  zone.scrollTop = defilement;
}

function choisirLangue() {
  t = textes(reglages.langue);
  traduire(t);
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
  if (c.reglages) {
    reglages = normaliser(c.reglages.newValue);
    choisirLangue();
  }
  if (c.etat) etat = c.etat.newValue;
  if (c.vues) vues = new Set(/** @type {string[]} */ (c.vues.newValue));
  if (c.reglages || c.etat || c.vues) {
    const surBouton = document.activeElement?.classList.contains("vu");
    afficher();
    if (surBouton) ($("contenu").querySelector(".vu") ?? $("contenu")).focus(); // keep the keyboard's place
  }
});

reglages = await lireReglages();
vues = await lireVues();
etat = (await chrome.storage.local.get("etat")).etat;
$("notifs").checked = reglages.notifs;
choisirLangue();
afficher();
rafraichir();
