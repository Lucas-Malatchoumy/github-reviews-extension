import { analyser, nouveautes, relancesDues } from "./logic.js";
import { lireReglages } from "./reglages.js";
import { lireVues, marquerVue } from "./vues.js";

const HOTE = "fr.mes_reviews.gh";
const MAX_NOTIFS = 4;

let enCours = null;

async function actualiser() {
  try {
    const r = await lireReglages();
    const rep = await chrome.runtime.sendNativeMessage(HOTE, { action: "lire" });
    if (!rep?.ok) throw new Error(rep?.erreur || "Réponse vide de gh.");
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
    await chrome.action.setTitle({ title: "Mes reviews GitHub : lecture impossible" });
  }
}

async function badge({ aRelire, nbRetours }, r) {
  const vues = await lireVues();
  const nbRelire = aRelire.filter((pr) => !vues.has(pr.cle)).length;
  const total = (r.badgeRelire ? nbRelire : 0) + (r.badgeRetours ? nbRetours : 0);
  await chrome.action.setBadgeBackgroundColor({ color: "#cf222e" });
  await chrome.action.setBadgeTextColor({ color: "#ffffff" });
  await chrome.action.setBadgeText({ text: total ? String(total) : "" });
  await chrome.action.setTitle({ title: `À relire : ${nbRelire}\nRetours sur mes PR : ${nbRetours}` });
}

const PHRASE = {
  demande: (q) => `${q} attend ta review`,
  commentaire: (q) => `${q} a commenté ta PR`,
  approuve: (q) => `${q} a approuvé ta PR`,
  changements: (q) => `${q} demande des changements`,
};

/** `cle` : ajoute le bouton « Marquer comme vu » pour cette demande de review. */
async function creer(id, title, message, cle) {
  if (cle) await chrome.storage.session.set({ [id]: cle });
  await chrome.notifications.create(id, {
    type: "basic", iconUrl: "icone.png", title, message,
    ...(cle && { buttons: [{ title: "Marquer comme vu" }] }),
  });
}

chrome.notifications.onButtonClicked.addListener(async (id) => {
  const cle = (await chrome.storage.session.get(id))[id];
  if (cle) await marquerVue(String(cle));
  chrome.notifications.clear(id);
});
chrome.notifications.onClosed.addListener((id) => { chrome.storage.session.remove(id); });

/** Une demande marquée comme vue dans la fenêtre n'a plus de raison d'être affichée à l'écran. */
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
  // Les demandes de review disparues sont oubliées : une review redemandée notifiera de nouveau.
  const actuels = new Set(evenements.map((e) => e.id));
  const garde = (vus ?? []).filter((id) => !id.startsWith("demande:") && !actuels.has(id)).slice(-2000);
  await chrome.storage.local.set({ vus: [...garde, ...actuels], debut });
  if (!r.notifs || !nouveaux.length) return;

  if (nouveaux.length > MAX_NOTIFS) {
    await creer("groupe", `${nouveaux.length} nouveautés sur tes reviews`,
      [...new Set(nouveaux.map((e) => e.ref))].slice(0, 5).join(", "));
    return;
  }
  for (const e of nouveaux) {
    await creer(`${e.id}|${e.url}`, PHRASE[e.type](e.qui), `${e.ref} · ${e.texte || e.titre}`, e.cle);
  }
}

const RELANCES = {
  relire: {
    un: (pr, duree) => `${pr.auteur.nom} attend ta review depuis ${duree}`,
    plusieurs: (n) => `${n} reviews t'attendent toujours`,
    detail: (pr, duree) => `${pr.auteur.nom} (${duree})`,
    recherche: "is:open is:pr review-requested:@me archived:false",
  },
  miennes: {
    un: (_pr, duree) => `Personne n'a relu ta PR depuis ${duree}`,
    plusieurs: (n) => `${n} de tes PR attendent une review`,
    detail: (pr, duree) => `${pr.ref} (${duree})`,
    recherche: "is:open is:pr author:@me archived:false",
  },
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
  const suivantes = {}; // on ne garde que les PR encore en attente
  for (const [genre, prs] of Object.entries(listes)) {
    for (const pr of prs) if (relances[pr.cle]) suivantes[pr.cle] = relances[pr.cle];
    const dues = relancesDues(prs, relances, r, maintenant);
    for (const pr of dues) suivantes[pr.cle] = maintenant.toDateString();
    if (dues.length) await envoyerRelance(genre, dues, maintenant);
  }
  await chrome.storage.local.set({ relances: suivantes });
}

async function envoyerRelance(genre, dues, maintenant) {
  const t = RELANCES[genre];
  const duree = (pr) => {
    const n = Math.floor((maintenant.getTime() - Date.parse(pr.depuis)) / 86400000);
    return `${n} jour${n > 1 ? "s" : ""}`;
  };
  if (dues.length === 1) {
    const [pr] = dues;
    await creer(`relance:${pr.cle}|${pr.url}`, t.un(pr, duree(pr)), `${pr.ref} · ${pr.titre}`, genre === "relire" ? pr.cle : null);
    return;
  }
  const suite = dues.length > 3 ? ` et ${dues.length - 3} de plus` : "";
  await creer(`relances-${genre}|https://github.com/pulls?q=${encodeURIComponent(t.recherche)}`,
    t.plusieurs(dues.length), dues.slice(0, 3).map((pr) => t.detail(pr, duree(pr))).join(", ") + suite);
}

chrome.notifications.onClicked.addListener((id) => {
  const url = id === "groupe" ? "https://github.com/pulls" : id.slice(id.indexOf("|") + 1);
  if (url.startsWith("https://github.com/")) chrome.tabs.create({ url });
  chrome.notifications.clear(id);
});

// Une seule lecture à la fois, même si le popup et l'alarme tombent ensemble.
const lancer = () => (enCours ??= actualiser().finally(() => { enCours = null; }));

async function programmer() {
  const { minutes } = await lireReglages();
  const a = await chrome.alarms.get("maj");
  if (a?.periodInMinutes !== minutes) await chrome.alarms.create("maj", { periodInMinutes: minutes });
}

// Un réglage modifié s'applique tout de suite, après la lecture éventuellement en cours.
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
    creer("test|https://github.com/pulls", "Les notifications fonctionnent", "Tu seras prévenu ici des reviews et des commentaires.")
      .then(() => repondre(true), () => repondre(false));
  } else return;
  return true;
});
