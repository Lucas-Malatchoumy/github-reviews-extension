import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { normaliser } from "../extension/reglages.js";
import { TEXTES, textes } from "../extension/textes.js";

const lire = (f) => readFileSync(join(import.meta.dirname, "..", f), "utf8");

test("English by default, French when the user picks it", () => {
  assert.equal(textes(normaliser().langue).lang, "en");
  assert.equal(textes(normaliser({ langue: "fr" }).langue).lang, "fr");
  assert.equal(textes(normaliser({ langue: "de" }).langue).lang, "en");
});

test("every text the HTML asks for exists in both languages", () => {
  for (const page of ["popup", "options"]) {
    const cles = [...lire(`extension/${page}.html`).matchAll(/data-t(?:-\w+)?="(\w+)"/g)].map((m) => m[1]);
    assert.ok(cles.length);
    for (const cle of cles) for (const t of Object.values(TEXTES)) assert.equal(typeof t[cle], "string", `${t.lang}.${cle}`);
  }
});

test("the native host's error codes are translated", () => {
  const codes = [...lire("host/gh_reviews_host.py").matchAll(/"([a-z]+_[a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(codes)].sort(), Object.keys(TEXTES.en.erreurs).sort());
});
