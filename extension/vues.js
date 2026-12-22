// Reviews the user chose not to do. A PR's key contains the request date: if the review is
// re-requested, the key changes and the PR is back in "To review".

/** @returns {Promise<Set<string>>} */
export const lireVues = async () => new Set(/** @type {any} */ (await chrome.storage.local.get({ vues: [] })).vues);

export async function marquerVue(cle, vue = true) {
  const vues = await lireVues();
  vues.delete(cle);
  if (vue) vues.add(cle);
  await chrome.storage.local.set({ vues: [...vues].slice(-500) });
}
