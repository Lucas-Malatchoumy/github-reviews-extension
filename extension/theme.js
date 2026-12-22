// Chargé avant l'affichage pour éviter un flash. Sans choix enregistré, on suit le système.
(() => {
  const racine = document.documentElement;
  const systeme = matchMedia("(prefers-color-scheme: dark)");
  const choix = () => localStorage.getItem("theme");
  const sombre = () => (choix() ?? (systeme.matches ? "sombre" : "clair")) === "sombre";

  function appliquer() {
    if (choix()) racine.dataset.theme = choix();
    else delete racine.dataset.theme;
    const b = document.getElementById("theme");
    if (!b) return;
    b.title = sombre() ? "Passer en clair" : "Passer en sombre";
    b.setAttribute("aria-label", b.title);
    b.dataset.sombre = String(sombre());
  }

  appliquer();
  addEventListener("storage", appliquer); // l'autre page de l'extension a changé de thème
  systeme.addEventListener("change", appliquer);
  document.addEventListener("DOMContentLoaded", () => {
    appliquer();
    document.getElementById("theme").addEventListener("click", () => {
      localStorage.setItem("theme", sombre() ? "clair" : "sombre");
      appliquer();
    });
  });
})();
