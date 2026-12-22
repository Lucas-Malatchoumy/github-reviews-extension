import assert from "node:assert/strict";
import { test } from "node:test";
import { analyser, joursTravailles, nouveautes, relancesDues, trierRelire } from "../extension/logic.js";
import { normaliser } from "../extension/reglages.js";
import { commentaire, demandee, demandes, equipe, personne, pr, prete, reponse, review } from "./fixtures.js";

// Dates locales (sans Z) : les résultats ne dépendent pas du fuseau de la machine.
const R = (r = {}) => normaliser(r);
const SEMAINE = [1, 2, 3, 4, 5];
const maPR = (champs) => analyser(reponse({ miennes: [pr(1, champs)] }), R()).miennes[0];

test("les jours non travaillés ne comptent pas", () => {
  assert.equal(joursTravailles("2026-12-18T16:00", "2026-12-22T16:00", SEMAINE), 2); // vendredi -> mardi
  assert.equal(joursTravailles("2026-12-19T10:00", "2026-12-21T00:00", SEMAINE), 0); // week-end
  assert.equal(joursTravailles("2026-12-22T10:00", "2026-12-24T10:00", [1, 2, 4, 5]), 1); // mercredi chômé
});

test("tri : en retard, puis les autres, puis les vues, la plus récente en premier", () => {
  const p = (cle, jour) => ({ cle, depuis: `2026-12-${jour}T09:00` });
  const l = trierRelire([p("vue", 10), p("hier", 21), p("vieille", 14), p("retard", 17), p("jour", 22)],
    R(), new Date("2026-12-22T11:00"), new Set(["vue"]));
  assert.deepEqual(l.map((x) => x.cle), ["retard", "vieille", "jour", "hier", "vue"]);
  assert.deepEqual(l.map((x) => x.retard), [true, true, false, false, false]);
});

test("relance : une fois par jour travaillé, dans les horaires", () => {
  const prs = [{ cle: "vieille", depuis: "2026-12-15T10:00" }, { cle: "neuve", depuis: "2026-12-22T08:00" }];
  const dues = (quand, faites = {}) => relancesDues(prs, faites, R(), new Date(quand)).map((x) => x.cle);
  const mardi = { vieille: new Date("2026-12-22T09:00").toDateString() };
  assert.deepEqual(dues("2026-12-22T10:00"), ["vieille"]);
  assert.deepEqual(dues("2026-12-22T15:00", mardi), []);
  assert.deepEqual(dues("2026-12-23T09:00", mardi), ["vieille"]);
  for (const hors of ["2026-12-22T08:59", "2026-12-22T18:00", "2026-12-26T12:00"]) assert.deepEqual(dues(hors), []);
});

test("l'attente part de la demande, et une review redemandée change de clé", () => {
  const lire = (...historique) => analyser(reponse({
    aRelire: [pr(1, { reviewRequests: demandes(personne("moi")), historique })],
  }), R()).aRelire[0];
  const a = lire(demandee("2026-12-10T10:00:00Z", personne("moi")), demandee("2026-12-15T10:00:00Z", personne("bob")));
  const b = lire(demandee("2026-12-10T10:00:00Z", personne("moi")), demandee("2026-12-20T10:00:00Z", personne("moi")));
  assert.equal(a.depuis, "2026-12-10T10:00:00Z");
  assert.notEqual(a.cle, b.cle);
  assert.equal(lire(demandee("2026-12-10T10:00:00Z", personne("moi")), prete("2026-12-12T10:00:00Z")).depuis, "2026-12-12T10:00:00Z");
});

test("demandes d'équipe et dépôts ignorés", () => {
  const data = reponse({ aRelire: [pr(1, { reviewRequests: demandes(personne("moi")) }), pr(2, { reviewRequests: demandes(equipe("front")) })] });
  const refs = (r) => analyser(data, R(r)).aRelire.map((p) => p.ref);
  assert.deepEqual(refs({}), ["boutique#1", "boutique#2"]);
  assert.deepEqual(refs({ equipes: false }), ["boutique#1"]);
  assert.deepEqual(refs({ depotsIgnores: ["Org/Boutique"] }), []);
});

test("statut de mes PR", () => {
  const change = review("CHANGES_REQUESTED", "alice", "2026-12-10T10:00:00Z");
  const approuve = review("APPROVED", "bob", "2026-12-10T10:00:00Z");
  const remarque = commentaire("alice", "2026-12-10T10:00:00Z", "Une question");
  assert.equal(maPR({}).statut, "attente");
  assert.equal(maPR({ reviews: [change, approuve], decisions: [change, approuve] }).statut, "corriger");
  assert.equal(maPR({ reviews: [change], decisions: [change], reviewRequests: demandes(personne("alice")) }).statut, "attente");
  assert.equal(maPR({ reviews: [approuve], decisions: [approuve], reviewDecision: "APPROVED" }).statut, "merger");
  assert.equal(maPR({ commentaires: [remarque] }).statut, "repondre");
  assert.equal(maPR({ commentaires: [remarque], commit: "2026-12-11T10:00:00Z" }).statut, "attente");
  assert.equal(maPR({ commentaires: [remarque, commentaire("moi", "2026-12-10T11:00:00Z", "Réponse")] }).statut, "attente");
  assert.equal(maPR({ commentaires: [commentaire("ci", "2026-12-10T10:00:00Z", "Build ok", "Bot")] }).statut, "attente");
});

test("on ne notifie que les événements nouveaux et postérieurs à l'installation", () => {
  const evts = [{ id: "a", date: "2026-12-10T10:00:00Z" }, { id: "b", date: "2026-12-22T10:00:00Z" }, { id: "demande:1" }];
  const debut = Date.parse("2026-12-20T00:00:00Z");
  assert.deepEqual(nouveautes(evts, null, debut), []);
  assert.deepEqual(nouveautes(evts, [], debut).map((e) => e.id), ["b", "demande:1"]);
  assert.deepEqual(nouveautes(evts, ["b"], debut).map((e) => e.id), ["demande:1"]);
});

test("les réglages abîmés sont corrigés", () => {
  assert.deepEqual(normaliser(normaliser({})), normaliser());
  assert.equal(normaliser({ heureDebut: 20, heureFin: 8 }).heureFin, 21);
  assert.equal(normaliser({ delai: "x" }).delai, 2);
  assert.deepEqual(normaliser({ depotsIgnores: [" Boutique ", "", "boutique"] }).depotsIgnores, ["boutique"]);
});
