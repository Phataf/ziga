/**
 * Vitrine (lot 12) : sans JavaScript par défaut, pages d'erreur comprises (410, 404, 503 : une erreur de chargement
 * prend les options des mises en page, pas celles de la page). Les pages publiques qui lisent leurs données dans le
 * navigateur (reçus du lot 09) le demandent explicitement.
 */
export const csr = false;
