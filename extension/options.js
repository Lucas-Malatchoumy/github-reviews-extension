import { DEFAUT, ecrireReglages, lireReglages, normaliser } from "./reglages.js";

const form = /** @type {HTMLFormElement} */ (document.getElementById("form"));
const statut = document.getElementById("statut");
const f = /** @type {any} */ (form.elements);
const CASES = ["notifs", "relanceRelire", "relanceMiennes", "equipes", "badgeRelire", "badgeRetours"];
const NOMBRES = ["delai", "heureDebut", "heureFin", "minutes"];
const jours = /** @type {HTMLInputElement[]} */ ([...form.querySelectorAll("[name=jours]")]);

for (let h = 0; h < 24; h++) f.heureDebut.add(new Option(`${h} h`, String(h)));
for (let h = 1; h <= 24; h++) f.heureFin.add(new Option(`${h} h`, String(h)));

function remplir(r) {
  for (const n of CASES) f[n].checked = r[n];
  for (const [t, actif] of Object.entries(r.types)) f[`types.${t}`].checked = actif;
  for (const n of NOMBRES) f[n].value = String(r[n]);
  for (const j of jours) j.checked = r.jours.includes(Number(j.value));
  f.depotsIgnores.value = r.depotsIgnores.join("\n");
  dependances();
}

function lire() {
  const r = { types: {} };
  for (const n of CASES) r[n] = f[n].checked;
  for (const t of Object.keys(DEFAUT.types)) r.types[t] = f[`types.${t}`].checked;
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

/** Une confirmation s'efface au bout de 2 s, une erreur reste jusqu'à sa correction. */
function dire(texte, erreur = false) {
  clearTimeout(minuteur);
  statut.textContent = texte;
  statut.className = erreur ? "visible erreur" : "visible";
  // Rejoue l'apparition même si le message précédent est encore affiché.
  if (!erreur) {
    statut.getAnimations().forEach((a) => { a.cancel(); a.play(); });
    minuteur = setTimeout(() => { statut.className = ""; }, 2000);
  }
}

async function enregistrer() {
  dependances();
  if (!f.delai.validity.valid) return dire("Le délai doit être entre 1 et 30 jours.", true);
  const r = normaliser(lire());
  if (!r.jours.length) return dire("Choisis au moins un jour travaillé.", true);
  f.heureFin.value = String(r.heureFin); // corrigée si elle précédait le début
  await ecrireReglages(r);
  dire("Enregistré");
}

form.addEventListener("change", enregistrer);
form.addEventListener("submit", (e) => e.preventDefault());
document.getElementById("tester").addEventListener("click", () => chrome.runtime.sendMessage("tester"));
document.getElementById("defaut").addEventListener("click", async () => {
  localStorage.removeItem("theme");
  dispatchEvent(new Event("storage")); // theme.js reprend le thème du système
  remplir(normaliser());
  await enregistrer();
  dire("Réglages par défaut rétablis");
});
// La case « Notifications » du popup peut changer pendant que cette page est ouverte.
chrome.storage.onChanged.addListener((c) => {
  if (c.reglages && !form.contains(document.activeElement)) remplir(normaliser(c.reglages.newValue));
});

remplir(await lireReglages());
