import js from "@eslint/js";
import globals from "globals";

export default [
  js.configs.recommended,
  { files: ["extension/**/*.js"], languageOptions: { globals: { ...globals.browser, chrome: "readonly" } } },
  { files: ["extension/theme.js"], languageOptions: { sourceType: "script" } },
  { files: ["test/**/*.js"], languageOptions: { globals: globals.node } },
];
