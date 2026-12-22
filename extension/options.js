import { DEFAUT, ecrireReglages, lireReglages, normaliser } from "./reglages.js";
import { textes, traduire } from "./textes.js";

const form = /** @type {HTMLFormElement} */ (document.getElementById("form"));
const statut = document.getElementById("statut");
const f = /** @type {any} */ (form.elements);
const CASES = ["notifs", "relanceRelire", "relanceMiennes", "equipes", "badgeRelire", "badgeRetours"];
const NOMBRES = ["delai", "heureDebut", "heureFin", "minutes"];
let t = textes(DEFAUT.langue);
const jours = /** @type {HTMLInputElement[]} */ ([...form.querySelectorAll("[name=jours]")]);

for (let h = 0; h < 24; h++) f.heureDebut.add(new Option("", String(h)));
for (let h = 1; h <= 24; h++) f.heureFin.add(new Option("", String(h)));

function choisirLangue(langue) {
  t = textes(langue);
  traduire(t);
  document.title = `${t.reglages} · ${chrome.runtime.getManifest().name}`;
  for (const o of [...f.heureDebut.options, ...f.heureFin.options]) o.textContent = t.heure(Number(o.value));
  for (const o of f.minutes.options) o.textContent = t.minutes(Number(o.value));
}

function remplir(r) {
  for (const n of CASES) f[n].checked = r[n];
  for (const [type, actif] of Object.entries(r.types)) f[`types.${type}`].checked = actif;
  for (const n of NOMBRES) f[n].value = String(r[n]);
  for (const j of jours) j.checked = r.jours.includes(Number(j.value));
  f.depotsIgnores.value = r.depotsIgnores.join("\n");
  f.langue.value = r.langue;
  choisirLangue(r.langue);
  dependances();
}

function lire() {
  const r = { types: {}, langue: f.langue.value };
  for (const n of CASES) r[n] = f[n].checked;
  for (const type of Object.keys(DEFAUT.types)) r.types[type] = f[`types.${type}`].checked;
  for (const n of NOMBRES) r[n] = Number(f[n].value);
  r.jours = jours.filter((j) => j.checked).map((j) => Number(j.value));
  r.depotsIgnores = f.depotsIgnores.value.split("\n");
  return r;
}

function dependances() {
  const actif = f.notifs.checked;
  for (const c of /** @type {NodeListOf<HTMLInputElement>} */ (form.querySelectorAll(".dep input, .dep select"))) c.disabled = !actif;
}

let minuteur = null;

/** A confirmation fades after 2 s, an error stays until it is fixed. */
function dire(texte, erreur = false) {
  clearTimeout(minuteur);
  statut.textContent = texte;
  statut.className = erreur ? "visible erreur" : "visible";
  // Replay the entrance even if the previous message is still showing.
  if (!erreur) {
    statut.getAnimations().forEach((a) => { a.cancel(); a.play(); });
    minuteur = setTimeout(() => { statut.className = ""; }, 2000);
  }
}

async function enregistrer() {
  dependances();
  choisirLangue(f.langue.value);
  if (!f.delai.validity.valid) return dire(t.delaiInvalide, true);
  const r = normaliser(lire());
  if (!r.jours.length) return dire(t.joursInvalides, true);
  f.heureFin.value = String(r.heureFin); // corrected if it was before the start
  await ecrireReglages(r);
  dire(t.enregistre);
}

form.addEventListener("change", enregistrer);
form.addEventListener("submit", (e) => e.preventDefault());
document.getElementById("tester").addEventListener("click", () => chrome.runtime.sendMessage("tester"));
document.getElementById("defaut").addEventListener("click", async () => {
  localStorage.removeItem("theme");
  dispatchEvent(new Event("storage")); // theme.js goes back to the system theme
  remplir(normaliser());
  await enregistrer();
  dire(t.retabli);
});
// The popup's "Notifications" switch can change while this page is open.
chrome.storage.onChanged.addListener((c) => {
  if (c.reglages && !form.contains(document.activeElement)) remplir(normaliser(c.reglages.newValue));
});

remplir(await lireReglages());
