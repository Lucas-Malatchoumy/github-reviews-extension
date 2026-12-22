// Transforme la réponse GraphQL en listes à afficher et en événements à notifier.
// Aucun accès réseau ici.

const base = (pr) => ({
  titre: pr.title, url: pr.url, ref: `${pr.repository.name}#${pr.number}`, brouillon: Boolean(pr.isDraft),
});
const personne = (a) => ({ nom: a?.login ?? a?.name ?? "?", avatar: a?.avatarUrl ?? null });
const extrait = (t) => {
  const s = (t ?? "").replace(/\s+/g, " ").trim();
  return s.length > 140 ? `${s.slice(0, 139).trimEnd()}…` : s;
};
const ETAT = { APPROVED: "approuve", CHANGES_REQUESTED: "changements", COMMENTED: "commentaire" };

/** Reviews et commentaires d'une PR, du plus ancien au plus récent, sans les bots. */
function activite(pr) {
  const reviews = pr.reviews.nodes.filter((r) => ETAT[r.state]).map((r) => ({
    id: r.id, type: ETAT[r.state], date: r.submittedAt, url: r.url, auteur: r.author,
    texte: extrait(r.bodyText || r.comments.nodes[0]?.bodyText),
  }));
  const commentaires = pr.comments.nodes.map((c) => ({
    id: c.id, type: "commentaire", date: c.createdAt, url: c.url, auteur: c.author, texte: extrait(c.bodyText),
  }));
  return [...reviews, ...commentaires]
    .filter((e) => e.auteur && e.auteur.__typename !== "Bot")
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** Un état par collègue. Le dernier avis tranché l'emporte sur un simple commentaire. */
function avisDesCollegues(pr, recus, moi) {
  const avis = new Map();
  for (const e of recus) avis.set(e.auteur.login, { ...personne(e.auteur), etat: "commentaire" });
  for (const r of pr.latestOpinionatedReviews.nodes) {
    if (!r.author || r.author.__typename === "Bot" || r.author.login === moi) continue;
    if (r.state === "APPROVED" || r.state === "CHANGES_REQUESTED") {
      avis.set(r.author.login, { ...personne(r.author), etat: ETAT[r.state] });
    }
  }
  // Review (re)demandée : c'est de nouveau au collègue de jouer.
  for (const { requestedReviewer: q } of pr.reviewRequests.nodes) {
    if (!q || q.__typename === "Bot" || q.login === moi || !(q.login ?? q.name)) continue;
    avis.set(q.login ?? q.name, { ...personne(q), etat: "attente" });
  }
  return [...avis.values()];
}

/** Date depuis laquelle une review est attendue. `concerne` choisit les demandes à compter. */
function attenteDepuis(pr, concerne) {
  const evts = pr.timelineItems.nodes.filter(Boolean);
  const demandes = evts.filter((e) => e.requestedReviewer && concerne(e.requestedReviewer));
  // Une PR en brouillon n'attend personne : on part au plus tôt de son passage en « prête ».
  const pretes = evts.filter((e) => e.__typename === "ReadyForReviewEvent");
  return [pr.createdAt, ...demandes.map((e) => e.createdAt), ...pretes.map((e) => e.createdAt)].sort().at(-1);
}

/** Jours travaillés écoulés, en fraction de jour. `jours` : 0 = dimanche ... 6 = samedi. */
export function joursTravailles(debut, fin, jours) {
  let t = new Date(debut);
  const f = new Date(fin);
  let ms = 0;
  while (t < f) {
    const demain = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1);
    const borne = demain < f ? demain : f;
    if (jours.includes(t.getDay())) ms += borne.getTime() - t.getTime();
    t = demain;
  }
  return ms / 86400000;
}

/** En retard, puis les autres, puis les vues ; la plus récente en premier dans chaque groupe. */
export function trierRelire(prs, r, maintenant, vues) {
  return prs
    .map((pr) => ({
      ...pr,
      vue: vues.has(pr.cle),
      retard: !vues.has(pr.cle) && joursTravailles(pr.depuis, maintenant, r.jours) >= r.delai,
    }))
    .sort((a, b) => Number(a.vue) - Number(b.vue) || Number(b.retard) - Number(a.retard) || Date.parse(b.depuis) - Date.parse(a.depuis));
}

/** PR à relancer maintenant : une fois par jour travaillé, dans la plage horaire. `faites` : clé -> jour. */
export function relancesDues(prs, faites, r, maintenant) {
  const h = maintenant.getHours();
  if (!r.jours.includes(maintenant.getDay()) || h < r.heureDebut || h >= r.heureFin) return [];
  return prs.filter((pr) => faites[pr.cle] !== maintenant.toDateString()
    && joursTravailles(pr.depuis, maintenant, r.jours) >= r.delai);
}

export function analyser(data, reglages) {
  const moi = data.viewer.login;
  const evenements = [];
  const visible = (pr) => pr?.url && !reglages.depotsIgnores.some((d) =>
    d === pr.repository.name.toLowerCase() || d === pr.repository.nameWithOwner.toLowerCase());
  const pourMoi = (pr) => pr.reviewRequests.nodes.some((n) => n.requestedReviewer?.login === moi);

  const aRelire = data.aRelire.nodes.filter((p) => visible(p) && (reglages.equipes || pourMoi(p))).map((pr) => {
    const b = base(pr);
    const auteur = personne(pr.author);
    const directe = pourMoi(pr);
    const equipes = new Set(pr.reviewRequests.nodes.map((n) => n.requestedReviewer?.name).filter(Boolean));
    const depuis = attenteDepuis(pr, (q) => (directe ? q.login === moi : equipes.has(q.name)));
    // La clé change si la review est redemandée : le délai repart alors de zéro.
    const cle = `${pr.id}:${depuis}`;
    evenements.push({ id: `demande:${pr.id}`, type: "demande", qui: auteur.nom, ref: b.ref, titre: b.titre, url: b.url, texte: "", cle });
    return { ...b, cle, auteur, depuis, directe, ajouts: pr.additions, retraits: pr.deletions };
  });

  const miennes = data.miennes.nodes.filter(visible).map((pr) => {
    const b = base(pr);
    const tout = activite(pr);
    const recus = tout.filter((e) => e.auteur.login !== moi);
    for (const e of recus) {
      evenements.push({ id: e.id, type: e.type, date: e.date, qui: e.auteur.login, ref: b.ref, titre: b.titre, url: e.url, texte: e.texte });
    }
    const avis = avisDesCollegues(pr, recus, moi);
    // Un commit ou une réponse de ma part solde les commentaires précédents.
    const maDerniere = [pr.commits.nodes[0]?.commit.committedDate ?? "",
      tout.findLast((e) => e.auteur.login === moi)?.date ?? ""].sort().at(-1);
    const nonLus = recus.filter((e) => e.type === "commentaire" && e.date > maDerniere);

    let statut = "attente";
    if (avis.some((a) => a.etat === "changements")) statut = "corriger";
    else if (nonLus.length) statut = "repondre";
    else if (pr.reviewDecision === "APPROVED" ||
      (!pr.reviewDecision && avis.some((a) => a.etat === "approuve"))) statut = "merger";

    const d = recus.findLast((e) => e.texte);
    const depuis = attenteDepuis(pr, () => true);
    return {
      ...b, avis, statut, depuis, cle: `${pr.id}:${depuis}`,
      sansReponse: !pr.isDraft && avis.every((a) => a.etat === "attente"),
      fils: pr.reviewThreads.nodes.filter((t) => !t.isResolved).length,
      dernier: d ? { ...personne(d.auteur), texte: d.texte, date: d.date, url: d.url } : null,
    };
  });

  return {
    v: 4, aRelire, miennes, evenements,
    // Le badge compte ce qui attend une action de ma part, hors merge.
    nbRetours: miennes.filter((p) => p.statut === "corriger" || p.statut === "repondre").length,
  };
}

/** Événements jamais vus. `vus` est null au tout premier passage : on ne notifie alors rien. */
export function nouveautes(evenements, vus, debut) {
  if (!vus) return [];
  const connus = new Set(vus);
  return evenements.filter((e) => !connus.has(e.id) && (!e.date || new Date(e.date).getTime() > debut));
}
