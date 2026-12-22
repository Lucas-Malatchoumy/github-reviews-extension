// Loaded before rendering to avoid a flash. Follows the system unless a choice was saved.
(() => {
  const racine = document.documentElement;
  const systeme = matchMedia("(prefers-color-scheme: dark)");
  const choix = () => localStorage.getItem("theme");
  const sombre = () => (choix() ?? (systeme.matches ? "sombre" : "clair")) === "sombre";

  function appliquer() {
    if (choix()) racine.dataset.theme = choix();
    else delete racine.dataset.theme;
    const b = document.getElementById("theme");
    if (b) b.dataset.sombre = String(sombre());
  }

  appliquer();
  addEventListener("storage", appliquer); // the extension's other page changed the theme
  systeme.addEventListener("change", appliquer);
  document.addEventListener("DOMContentLoaded", () => {
    appliquer();
    document.getElementById("theme").addEventListener("click", () => {
      localStorage.setItem("theme", sombre() ? "clair" : "sombre");
      appliquer();
    });
  });
})();
