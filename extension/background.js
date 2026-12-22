import { analyser, nouveautes, relancesDues } from "./logic.js";
import { lireReglages } from "./reglages.js";
import { textes } from "./textes.js";
import { lireVues, marquerVue } from "./vues.js";

const HOTE = "fr.mes_reviews.gh";
const MAX_NOTIFS = 4;

let enCours = null;

async function actualiser() {
  const r = await lireReglages();
  try {
    const rep = await chrome.runtime.sendNativeMessage(HOTE, { action: "lire" });
    if (!rep?.ok) throw new Error(rep?.erreur || "reponse_vide");
    const { evenements, ...etat } = analyser(rep.data, r);
    await chrome.storage.local.set({
      etat: { ...etat, avertissement: rep.avertissement ?? null, maj: Date.now(), erreur: null },
    });
    await badge(etat, r);
    await notifier(evenements, r);
    await relancer(etat, r);
  } catch (e) {
    /** @type {any} */
    const { etat = {} } = await chrome.storage.local.get("etat");
    await chrome.storage.local.set({ etat: { ...etat, erreur: String(e?.message ?? e) } });
    await chrome.action.setBadgeBackgroundColor({ color: "#6e7781" });
    await chrome.action.setBadgeText({ text: "!" });
    await chrome.action.setTitle({ title: `${chrome.runtime.getManifest().name}\n${textes(r.langue).bulleErreur}` });
  }
}

async function badge({ aRelire, nbRetours }, r) {
  const vues = await lireVues();
  const nbRelire = aRelire.filter((pr) => !vues.has(pr.cle)).length;
  const total = (r.badgeRelire ? nbRelire : 0) + (r.badgeRetours ? nbRetours : 0);
  await chrome.action.setBadgeBackgroundColor({ color: "#cf222e" });
  await chrome.action.setBadgeTextColor({ color: "#ffffff" });
  await chrome.action.setBadgeText({ text: total ? String(total) : "" });
  await chrome.action.setTitle({ title: textes(r.langue).bulle(nbRelire, nbRetours) });
}

/** `cle` adds the "Mark as seen" button for that review request. */
async function creer(id, title, message, cle = null) {
  const { marquerVu } = textes((await lireReglages()).langue);
  if (cle) await chrome.storage.session.set({ [id]: cle });
  await chrome.notifications.create(id, {
    type: "basic", iconUrl: "icone.png", title, message,
    ...(cle && { buttons: [{ title: marquerVu }] }),
  });
}

chrome.notifications.onButtonClicked.addListener(async (id) => {
  const cle = (await chrome.storage.session.get(id))[id];
  if (cle) await marquerVue(String(cle));
  chrome.notifications.clear(id);
});
chrome.notifications.onClosed.addListener((id) => { chrome.storage.session.remove(id); });

/** A request marked as seen in the popup no longer needs its notification on screen. */
async function retirerNotifsVues() {
  const vues = await lireVues();
  for (const [id, cle] of Object.entries(await chrome.storage.session.get())) {
    if (vues.has(String(cle))) chrome.notifications.clear(id);
  }
}

async function notifier(evenements, r) {
  /** @type {any} */
  const { vus = null, debut = Date.now() } = await chrome.storage.local.get(["vus", "debut"]);
  const nouveaux = nouveautes(evenements, vus, debut).filter((e) => r.types[e.type]);
  // Review requests that are gone are forgotten, so a re-requested review notifies again.
  const actuels = new Set(evenements.map((e) => e.id));
  const garde = (vus ?? []).filter((id) => !id.startsWith("demande:") && !actuels.has(id)).slice(-2000);
  await chrome.storage.local.set({ vus: [...garde, ...actuels], debut });
  if (!r.notifs || !nouveaux.length) return;

  const t = textes(r.langue);
  if (nouveaux.length > MAX_NOTIFS) {
    await creer("groupe", t.nouveautes(nouveaux.length),
      [...new Set(nouveaux.map((e) => e.ref))].slice(0, 5).join(", "));
    return;
  }
  for (const e of nouveaux) {
    await creer(`${e.id}|${e.url}`, t.evenement[e.type](e.qui), `${e.ref} · ${e.texte || e.titre}`, e.cle);
  }
}

const RECHERCHES = {
  relire: "is:open is:pr review-requested:@me archived:false",
  miennes: "is:open is:pr author:@me archived:false",
};

async function relancer(etat, r) {
  if (!r.notifs) return;
  /** @type {any} */
  const { relances = {} } = await chrome.storage.local.get("relances");
  const vues = await lireVues();
  const maintenant = new Date();
  const listes = {
    relire: r.relanceRelire ? etat.aRelire.filter((pr) => !vues.has(pr.cle)) : [],
    miennes: r.relanceMiennes ? etat.miennes.filter((p) => p.sansReponse) : [],
  };
  const suivantes = {}; // only keep PRs that are still waiting
  for (const [genre, prs] of Object.entries(listes)) {
    for (const pr of prs) if (relances[pr.cle]) suivantes[pr.cle] = relances[pr.cle];
    const dues = relancesDues(prs, relances, r, maintenant);
    for (const pr of dues) suivantes[pr.cle] = maintenant.toDateString();
    if (dues.length) await envoyerRelance(genre, dues, maintenant, textes(r.langue));
  }
  await chrome.storage.local.set({ relances: suivantes });
}

async function envoyerRelance(genre, dues, maintenant, t) {
  const duree = (pr) => t.duree(Math.floor((maintenant.getTime() - Date.parse(pr.depuis)) / 86400000));
  if (dues.length === 1) {
    const [pr] = dues;
    await creer(`relance:${pr.cle}|${pr.url}`, t.relance[genre].un(pr.auteur?.nom, duree(pr)), `${pr.ref} · ${pr.titre}`, genre === "relire" ? pr.cle : null);
    return;
  }
  const suite = dues.length > 3 ? t.etPlus(dues.length - 3) : "";
  await creer(`relances-${genre}|https://github.com/pulls?q=${encodeURIComponent(RECHERCHES[genre])}`,
    t.relance[genre].plusieurs(dues.length),
    dues.slice(0, 3).map((pr) => `${genre === "relire" ? pr.auteur.nom : pr.ref} (${duree(pr)})`).join(", ") + suite);
}

chrome.notifications.onClicked.addListener((id) => {
  const url = id === "groupe" ? "https://github.com/pulls" : id.slice(id.indexOf("|") + 1);
  if (url.startsWith("https://github.com/")) chrome.tabs.create({ url });
  chrome.notifications.clear(id);
});

// Only one read at a time, even if the popup and the alarm fire together.
const lancer = () => (enCours ??= actualiser().finally(() => { enCours = null; }));

async function programmer() {
  const { minutes } = await lireReglages();
  const a = await chrome.alarms.get("maj");
  if (a?.periodInMinutes !== minutes) await chrome.alarms.create("maj", { periodInMinutes: minutes });
}

// A changed setting applies right away, once any read in progress is done.
chrome.storage.onChanged.addListener(async (c) => {
  if (c.vues) {
    /** @type {any} */
    const { etat } = await chrome.storage.local.get("etat");
    if (etat?.aRelire && !etat.erreur) await badge(etat, await lireReglages());
    await retirerNotifsVues();
  }
  if (!c.reglages) return;
  await programmer();
  await enCours;
  lancer();
});

chrome.runtime.onInstalled.addListener(() => { programmer(); lancer(); });
chrome.runtime.onStartup.addListener(() => { programmer(); lancer(); });
chrome.alarms.onAlarm.addListener(() => { lancer(); });
chrome.runtime.onMessage.addListener((msg, _exp, repondre) => {
  if (msg === "actualiser") lancer().then(() => repondre(true));
  else if (msg === "tester") {
    lireReglages()
      .then(({ langue }) => creer("test|https://github.com/pulls", textes(langue).test[0], textes(langue).test[1]))
      .then(() => repondre(true), () => repondre(false));
  } else return;
  return true;
});
