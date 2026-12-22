#!/usr/bin/env python3
"""Native host linking the "PR Review Reminder" extension to the gh command.

It only ever runs one fixed, read-only query. The content of the message sent by
the extension is ignored, and the token stays in gh.
Its own errors are codes, translated by the extension (textes.js).
"""
import json
import os
import struct
import subprocess
import sys

GH = "@GH@"  # path filled in by install.sh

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


# For --test, run by install.sh. The extension has its own translations.
ERREURS = {
    "gh_introuvable": "gh was not found. Run install.sh again.",
    "delai_depasse": "GitHub is not responding.",
    "reponse_vide": "gh returned nothing.",
}


def lire_message():
    """Reads and discards Chrome's message: 4 bytes of length, then JSON."""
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
        return {"ok": False, "erreur": "gh_introuvable"}
    except subprocess.TimeoutExpired:
        return {"ok": False, "erreur": "delai_depasse"}
    try:
        rep = json.loads(p.stdout)
    except ValueError:
        rep = {}
    data = rep.get("data") or {}
    erreurs = "\n".join(dict.fromkeys(e.get("message", "") for e in rep.get("errors") or []))
    if all(data.get(c) for c in ("viewer", "aRelire", "miennes")):
        # GitHub can answer partially, for example when SSO access is missing.
        return {"ok": True, "data": data,
                "avertissement": erreurs or None}
    return {"ok": False, "erreur": erreurs or p.stderr.strip()[:500] or "reponse_vide"}


if __name__ == "__main__":
    if sys.argv[1:] == ["--test"]:
        r = interroger()
        if not r["ok"]:
            sys.exit("Failed: " + ERREURS.get(r["erreur"], r["erreur"]))
        d = r["data"]
        print(f"Signed in as {d['viewer']['login']}. "
              f"PRs to review: {len(d['aRelire']['nodes'])}. Your open PRs: {len(d['miennes']['nodes'])}.")
        if r["avertissement"]:
            print("The list may be incomplete: " + r["avertissement"])
    else:
        lire_message()
        repondre(interroger())
