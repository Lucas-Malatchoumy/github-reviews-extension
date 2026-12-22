// Reviews que l'utilisateur a choisi de ne pas faire. La clé d'une PR contient la date de la
// demande : si la review est redemandée, la clé change et la PR redevient « à relire ».

/** @returns {Promise<Set<string>>} */
export const lireVues = async () => new Set(/** @type {any} */ (await chrome.storage.local.get({ vues: [] })).vues);

export async function marquerVue(cle, vue = true) {
  const vues = await lireVues();
  vues.delete(cle);
  if (vue) vues.add(cle);
  await chrome.storage.local.set({ vues: [...vues].slice(-500) });
}
