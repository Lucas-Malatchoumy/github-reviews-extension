// Réponses GitHub minimales, avec des noms inventés.
const noeuds = (...nodes) => ({ nodes });
export const personne = (login, type = "User") => ({ __typename: type, login, avatarUrl: `https://avatars.githubusercontent.com/${login}` });
export const equipe = (name) => ({ __typename: "Team", name });
export const demandes = (...qui) => noeuds(...qui.map((requestedReviewer) => ({ requestedReviewer })));
export const demandee = (createdAt, requestedReviewer) => ({ __typename: "ReviewRequestedEvent", createdAt, requestedReviewer });
export const prete = (createdAt) => ({ __typename: "ReadyForReviewEvent", createdAt });

let n = 0;
export const review = (state, qui, submittedAt, bodyText = "") => ({
  id: `R${++n}`, state, submittedAt, bodyText, url: `https://github.com/org/boutique/pull/1#r${n}`,
  author: personne(qui), comments: noeuds(),
});
export const commentaire = (qui, createdAt, bodyText, type) => ({
  id: `C${++n}`, createdAt, bodyText, url: `https://github.com/org/boutique/pull/1#c${n}`, author: personne(qui, type),
});

export function pr(number, champs = {}) {
  const { reviews = [], commentaires = [], historique = [], decisions = [], commit = "2026-12-01T10:00:00Z", ...reste } = champs;
  return {
    id: `PR${number}`, number, title: `PR ${number}`, url: `https://github.com/org/boutique/pull/${number}`,
    isDraft: false, createdAt: "2026-12-01T10:00:00Z", reviewDecision: null, additions: 1, deletions: 1,
    author: personne("thomas"), repository: { name: "boutique", nameWithOwner: "org/boutique" },
    commits: noeuds({ commit: { committedDate: commit } }), reviewThreads: noeuds(),
    reviewRequests: demandes(), reviews: noeuds(...reviews), latestOpinionatedReviews: noeuds(...decisions),
    comments: noeuds(...commentaires), timelineItems: noeuds(...historique), ...reste,
  };
}
export const reponse = ({ aRelire = [], miennes = [] }) => ({
  viewer: { login: "moi" }, aRelire: noeuds(...aRelire), miennes: noeuds(...miennes),
});
