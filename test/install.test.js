import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const script = join(import.meta.dirname, "..", "install.sh");
const DEFAUT = "pr-review-reminder";
const ANCIEN = ".local/share/mes-reviews";

/** An empty home folder with Chrome and a fake gh. */
function maison(t) {
  const home = mkdtempSync(join(tmpdir(), "install-"));
  t.after(() => rmSync(home, { recursive: true }));
  mkdirSync(join(home, ".config/google-chrome"), { recursive: true });
  mkdirSync(join(home, "bin"));
  writeFileSync(join(home, "reponse"), JSON.stringify({ data: { viewer: { login: "me" }, aRelire: { nodes: [] }, miennes: { nodes: [] } } }));
  writeFileSync(join(home, "bin/gh"), `#!/bin/sh\ncat "${join(home, "reponse")}"\n`);
  chmodSync(join(home, "bin/gh"), 0o755);
  const json = join(home, ".config/google-chrome/NativeMessagingHosts/fr.mes_reviews.gh.json");
  return {
    chemin: (...p) => join(home, ...p),
    existe: (...p) => existsSync(join(home, ...p)),
    pont: () => (existsSync(json) ? JSON.parse(readFileSync(json, "utf8")).path : null),
    lancer: (...args) => spawnSync("bash", [script, ...args], {
      cwd: home, encoding: "utf8",
      env: { HOME: home, XDG_CONFIG_HOME: join(home, ".config"), PATH: `${join(home, "bin")}:${process.env.PATH}` },
    }),
  };
}

test("installs in the default folder, then removes everything", (t) => {
  const m = maison(t);
  const { status, stdout } = m.lancer();
  assert.equal(status, 0);
  assert.match(stdout, /Signed in as me/);
  assert.ok(m.existe(DEFAUT, "extension/manifest.json"));
  assert.equal(m.pont(), m.chemin(DEFAUT, "gh_reviews_host.py"));
  assert.equal(m.lancer("--uninstall").status, 0);
  assert.equal(m.existe(DEFAUT), false);
  assert.equal(m.pont(), null);
});

test("--dir is remembered by updates and by the uninstall, which spares other files", (t) => {
  const m = maison(t);
  assert.equal(m.lancer("--dir", "my tools").status, 0); // relative, with a space
  writeFileSync(m.chemin("my tools/notes.txt"), "mine");
  writeFileSync(m.chemin("my tools/extension/old.js"), "");
  assert.equal(m.lancer().status, 0);
  assert.equal(m.pont(), m.chemin("my tools/gh_reviews_host.py"));
  assert.equal(m.existe("my tools/extension/old.js"), false);
  assert.equal(m.existe(DEFAUT), false);
  assert.equal(m.lancer("--uninstall").status, 0);
  assert.deepEqual(readdirSync(m.chemin("my tools")), ["notes.txt"]);
});

test("refuses a folder that holds something else, and bad options", (t) => {
  const m = maison(t);
  mkdirSync(m.chemin("project/extension"), { recursive: true });
  const { status, stderr } = m.lancer("--dir", "project");
  assert.equal(status, 1);
  assert.match(stderr, /already contains something else/);
  assert.deepEqual(readdirSync(m.chemin("project/extension")), []);
  assert.equal(m.lancer("--dir").status, 1);
  assert.equal(m.lancer("--nope").status, 1);
  assert.equal(m.pont(), null);
});

test("moves an installation from the old folder without deleting it", (t) => {
  const m = maison(t);
  m.lancer("--dir", ANCIEN);
  const { status, stdout } = m.lancer();
  assert.equal(status, 0);
  assert.match(stdout, /The folder has changed/);
  assert.equal(m.pont(), m.chemin(DEFAUT, "gh_reviews_host.py"));
  assert.ok(m.existe(ANCIEN, "extension/manifest.json"));
  m.lancer("--uninstall");
  assert.equal(m.existe(ANCIEN), false);
});
