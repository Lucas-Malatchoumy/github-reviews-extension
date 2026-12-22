import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { buildSchema, parse, validate } from "graphql";

const racine = join(import.meta.dirname, "..");
const lire = (f) => readFileSync(join(racine, f), "utf8");
const source = lire("host/gh_reviews_host.py");
const manifest = JSON.parse(lire("extension/manifest.json"));
const dossier = mkdtempSync(join(tmpdir(), "gh-reviews-"));
after(() => rmSync(dossier, { recursive: true }));

/** Lance le pont comme le fait Chrome, avec un faux gh. */
function interroger(sortie, code = 0) {
  const gh = join(dossier, "gh");
  const hote = join(dossier, "hote.py");
  writeFileSync(join(dossier, "sortie"), sortie);
  writeFileSync(gh, `#!/bin/sh\ncat "${join(dossier, "sortie")}"\necho "message de gh" >&2\nexit ${code}\n`);
  chmodSync(gh, 0o755);
  writeFileSync(hote, source.replace("@GH@", gh));
  const corps = Buffer.from('{"action":"lire"}');
  const taille = Buffer.alloc(4);
  taille.writeUInt32LE(corps.length);
  const { stdout } = spawnSync("python3", [hote], { input: Buffer.concat([taille, corps]) });
  assert.equal(stdout.readUInt32LE(0), stdout.length - 4);
  return JSON.parse(stdout.subarray(4).toString());
}

test("la requête est valide pour l'API GitHub et ne modifie rien", () => {
  const sdl = lire("node_modules/@octokit/graphql-schema/schema.graphql");
  const requete = parse(source.match(/REQUETE = """([\s\S]*?)"""/)[1]);
  assert.deepEqual(validate(buildSchema(sdl, { assumeValid: true }), requete), []);
  const operations = requete.definitions.filter((d) => d.kind === "OperationDefinition").map((d) => d.operation);
  assert.deepEqual(operations, ["query"]);
});

test("réponses complète, partielle et en erreur", () => {
  const data = { viewer: { login: "moi" }, aRelire: { nodes: [] }, miennes: { nodes: [] } };
  assert.deepEqual(interroger(JSON.stringify({ data })), { ok: true, data, avertissement: null });
  const partielle = interroger(JSON.stringify({ data, errors: [{ message: "SAML" }] }), 1);
  assert.equal(partielle.ok, true);
  assert.match(partielle.avertissement, /SAML/);
  assert.deepEqual(interroger("", 4), { ok: false, erreur: "message de gh" });
});

test("install.sh autorise bien l'identifiant de cette extension", () => {
  const empreinte = createHash("sha256").update(Buffer.from(manifest.key, "base64")).digest("hex").slice(0, 32);
  const id = [...empreinte].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join("");
  assert.match(lire("install.sh"), new RegExp(`^ID="${id}"$`, "m"));
});

test("l'extension ne demande aucun accès aux sites", () => {
  assert.deepEqual(manifest.permissions, ["alarms", "nativeMessaging", "notifications", "storage"]);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
});
