#!/usr/bin/env python3
"""Pont entre l'extension « Mes reviews GitHub » et la commande gh.

Il n'exécute qu'une seule requête, fixe et en lecture seule. Le contenu du message
envoyé par l'extension est ignoré, et le token reste dans gh.
"""
import json
import os
import struct
import subprocess
import sys

GH = "@GH@"  # chemin rempli par install.sh

REQUETE = """
query {
  viewer { login }
  aRelire: search(type: ISSUE, first: 50,
    query: "is:open is:pr draft:false archived:false review-requested:@me sort:created-asc") {
    nodes { ... on PullRequest {
      id number title url isDraft createdAt additions deletions
      author { __typename login avatarUrl(size: 48) }
      repository { name nameWithOwner }
      reviewRequests(first: 30) { nodes { requestedReviewer {
        __typename ... on User { login } ... on Team { name } } } }
      ...Demandes
    } }
  }
  miennes: search(type: ISSUE, first: 30,
    query: "is:open is:pr archived:false author:@me sort:updated-desc") {
    nodes { ... on PullRequest {
      id number title url isDraft createdAt reviewDecision
      ...Demandes
      repository { name nameWithOwner }
      commits(last: 1) { nodes { commit { committedDate } } }
      reviewThreads(first: 100) { nodes { isResolved } }
      latestOpinionatedReviews(first: 30) { nodes { state author { ...Qui } } }
      reviews(last: 30) { nodes {
        id state submittedAt url bodyText author { ...Qui }
        comments(first: 1) { nodes { bodyText } } } }
      comments(last: 20) { nodes { id createdAt url bodyText author { ...Qui } } }
      reviewRequests(first: 30) { nodes { requestedReviewer {
        __typename ... on User { login avatarUrl(size: 48) } ... on Team { name } } } }
    } }
  }
}
fragment Demandes on PullRequest {
  timelineItems(last: 30, itemTypes: [REVIEW_REQUESTED_EVENT, READY_FOR_REVIEW_EVENT]) { nodes {
    __typename
    ... on ReadyForReviewEvent { createdAt }
    ... on ReviewRequestedEvent { createdAt requestedReviewer {
      __typename ... on User { login } ... on Team { name } } } } }
}
fragment Qui on Actor { __typename login avatarUrl(size: 48) }
"""


def lire_message():
    """Lit et jette le message de Chrome : 4 octets de taille puis du JSON."""
    entete = sys.stdin.buffer.read(4)
    if len(entete) == 4:
        sys.stdin.buffer.read(struct.unpack("=I", entete)[0])


def repondre(objet):
    corps = json.dumps(objet).encode()
    sys.stdout.buffer.write(struct.pack("=I", len(corps)) + corps)
    sys.stdout.buffer.flush()


def interroger():
    env = {**os.environ, "GH_PROMPT_DISABLED": "1", "NO_COLOR": "1"}
    try:
        p = subprocess.run([GH, "api", "graphql", "--hostname", "github.com", "-f", "query=" + REQUETE],
                           capture_output=True, text=True, timeout=45, env=env,
                           stdin=subprocess.DEVNULL)
    except FileNotFoundError:
        return {"ok": False, "erreur": "gh est introuvable. Relance install.sh."}
    except subprocess.TimeoutExpired:
        return {"ok": False, "erreur": "GitHub ne répond pas."}
    try:
        rep = json.loads(p.stdout)
    except ValueError:
        rep = {}
    data = rep.get("data") or {}
    erreurs = "\n".join(dict.fromkeys(e.get("message", "") for e in rep.get("errors") or []))
    if all(data.get(c) for c in ("viewer", "aRelire", "miennes")):
        # GitHub peut répondre partiellement, par exemple si l'accès SSO manque.
        return {"ok": True, "data": data,
                "avertissement": f"Liste peut-être incomplète : {erreurs}" if erreurs else None}
    return {"ok": False, "erreur": erreurs or p.stderr.strip()[:500] or "gh n'a rien renvoyé."}


if __name__ == "__main__":
    if sys.argv[1:] == ["--test"]:
        r = interroger()
        if not r["ok"]:
            sys.exit("Échec : " + r["erreur"])
        d = r["data"]
        print(f"Connecté : {d['viewer']['login']}. "
              f"{len(d['aRelire']['nodes'])} PR à relire, {len(d['miennes']['nodes'])} PR à toi.")
        if r["avertissement"]:
            print(r["avertissement"])
    else:
        lire_message()
        repondre(interroger())
