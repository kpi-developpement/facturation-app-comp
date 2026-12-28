const CLE = "recherche-longue";

/** Une liste de milliers d'EPS ne tient pas dans une URL : elle reste dans l'onglet, l'URL garde un repère. */
export function ecrireRecherche(q: string): string {
  if (q.length <= 1000) return q;
  sessionStorage.setItem(CLE, q);
  return `@liste-${Date.now()}`;
}

export function lireRecherche(q: string): string {
  if (!q.startsWith("@liste-")) return q;
  return (typeof window !== "undefined" && sessionStorage.getItem(CLE)) || q;
}

/** Les numéros d'une recherche. « EPS » sépare aussi, comme côté backend. */
export const numeros = (q: string): string[] => q.replace(/EPS/gi, " ").split(/[\s,;]+/).map((m) => m.replace(/\D/g, "")).filter(Boolean);
