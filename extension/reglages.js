// User settings, with their default values.

export const DEFAUT = {
  notifs: true,
  types: { demande: true, commentaire: true, approuve: true, changements: true },
  relanceRelire: true,
  relanceMiennes: false,
  delai: 2,
  jours: [1, 2, 3, 4, 5], // 0 = Sunday
  heureDebut: 9,
  heureFin: 18,
  equipes: true,
  badgeRelire: true,
  badgeRetours: true,
  depotsIgnores: [],
  minutes: 2,
  langue: "en",
};

const entier = (v, min, max, defaut) => (Number.isInteger(v) && v >= min && v <= max ? v : defaut);

/** Completes and fixes stored settings, whichever version wrote them. */
export function normaliser(r = {}) {
  const n = {};
  for (const [cle, v] of Object.entries(DEFAUT)) if (typeof v === "boolean") n[cle] = typeof r[cle] === "boolean" ? r[cle] : v;
  n.types = {};
  for (const t of Object.keys(DEFAUT.types)) n.types[t] = r.types?.[t] !== false;
  n.delai = entier(r.delai, 1, 30, DEFAUT.delai);
  n.minutes = entier(r.minutes, 1, 60, DEFAUT.minutes);
  n.langue = ["en", "fr"].includes(r.langue) ? r.langue : DEFAUT.langue;
  n.jours = Array.isArray(r.jours) ? [0, 1, 2, 3, 4, 5, 6].filter((j) => r.jours.includes(j)) : [...DEFAUT.jours];
  n.heureDebut = entier(r.heureDebut, 0, 23, DEFAUT.heureDebut);
  n.heureFin = entier(r.heureFin, 1, 24, DEFAUT.heureFin);
  if (n.heureFin <= n.heureDebut) n.heureFin = n.heureDebut + 1;
  n.depotsIgnores = Array.isArray(r.depotsIgnores)
    ? [...new Set(r.depotsIgnores.map((d) => String(d).trim().toLowerCase()).filter(Boolean))] : [];
  return n;
}

export async function lireReglages() {
  const { reglages, notifs, delai } = await chrome.storage.local.get(["reglages", "notifs", "delai"]);
  if (reglages) return normaliser(reglages);
  // Carry over choices made before version 1.3.
  return normaliser({ notifs, delai, relanceRelire: delai !== 0 });
}

export const ecrireReglages = (r) => chrome.storage.local.set({ reglages: normaliser(r) });
