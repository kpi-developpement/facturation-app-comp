import type { Categorie, Source } from "./types";

const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const eur0 = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const ent = new Intl.NumberFormat("fr-FR");

export const euros = (v: number | null | undefined) => (v == null ? "" : eur.format(v));
export const eurosRonds = (v: number) => eur0.format(v);
export const nombre = (v: number) => ent.format(v);
export const pluriel = (n: number, un: string, plusieurs = un + "s") => `${nombre(n)} ${n > 1 ? plusieurs : un}`;

export const SOURCES: Source[] = ["KYNTUS", "GRINGOTTS", "SYNTHESE"];
export const NOM_SOURCE: Record<Source, string> = { KYNTUS: "Kyntus", GRINGOTTS: "Gringotts", SYNTHESE: "Synthèse" };

export const CATEGORIES: { id: Categorie; court: string; ton: "manque" | "double" | "ecart" | "info" }[] = [
  { id: "MANQUANT", court: "Manquant", ton: "manque" },
  { id: "DOUBLON_PERIODE", court: "Doublon entre périodes", ton: "double" },
  { id: "DOUBLON_FICHIER", court: "Doublon même période", ton: "double" },
  { id: "RACC_ET_SAV", court: "RACC et SAV", ton: "double" },
  { id: "DEJA_FACTURE", court: "Déjà facturé", ton: "double" },
  { id: "ECART_MONTANT", court: "Écart de montant", ton: "ecart" },
  { id: "PERIODE_DECALEE", court: "Période décalée", ton: "info" },
];
export const categorie = (id: Categorie) => CATEGORIES.find((c) => c.id === id)!;

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
/** 2025-M07 → { mois: "juil.", annee: "2025" } */
export const lirePeriode = (p: string) => ({ mois: MOIS[Number(p.slice(6)) - 1], annee: p.slice(0, 4) });

/** Toutes les périodes entre la première et la dernière, trous compris : un mois sans aucun fichier doit se voir. */
export function etendue(periodes: string[]): string[] {
  if (!periodes.length) return [];
  const rang = (p: string) => Number(p.slice(0, 4)) * 12 + Number(p.slice(6)) - 1;
  const rangs = periodes.map(rang);
  const r: string[] = [];
  for (let i = Math.min(...rangs); i <= Math.max(...rangs); i++) r.push(`${Math.floor(i / 12)}-M${String((i % 12) + 1).padStart(2, "0")}`);
  return r;
}

export function lienEps(f: Record<string, string | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
  return `/eps?${p}`;
}
