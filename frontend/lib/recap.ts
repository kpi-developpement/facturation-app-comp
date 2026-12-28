import type { DetailInjection, Feuille } from "./types";

export type AVerifier = { feuille: Feuille; texte: string; action?: { nom: string; correction: { periode?: string; ignoree?: boolean } } };

export const nomCourt = (chemin: string) => chemin.split("/").at(-1)!;
export const cleCase = (f: Pick<Feuille, "source" | "type" | "periode">) => `${f.source}|${f.type}|${f.periode}`;
export const utilisees = (d: DetailInjection) => d.feuilles.filter((f) => f.role === "CROISEE" && !f.ignoree);

/** Tout ce que l'utilisateur doit regarder avant de valider, la chose à faire à côté. */
export function aVerifier(d: DetailInjection): AVerifier[] {
  const r: AVerifier[] = [];
  const parCase = new Map<string, Feuille[]>();
  for (const f of utilisees(d)) parCase.set(cleCase(f), [...(parCase.get(cleCase(f)) ?? []), f]);

  for (const f of d.feuilles) {
    if (f.role === "NON_COMPRISE") for (const a of f.alertes) r.push({ feuille: f, texte: a.texte });
    if (f.role !== "CROISEE") continue;
    if (f.ignoree) {
      r.push({ feuille: f, texte: f.alertes.at(-1)?.texte ?? "Feuille ignorée", action: { nom: "Remettre", correction: { ignoree: false } } });
      continue;
    }
    if (!f.periode) r.push({ feuille: f, texte: "Période introuvable dans le nom : choisis-la dans le tableau des feuilles", action: f.moisRdv ? { nom: `Utiliser ${f.moisRdv}`, correction: { periode: f.moisRdv } } : undefined });
    if (!f.type) r.push({ feuille: f, texte: "RACC ou SAV ? Choisis le type dans le tableau des feuilles" });
    if (f.periode && f.moisRdv && f.moisRdv !== f.periode && (f.partRdv ?? 0) >= 50) {
      r.push({ feuille: f, texte: `Le nom dit ${f.periode}, mais ${f.partRdv} % des DATE_RDV sont en ${f.moisRdv}`, action: { nom: `Utiliser ${f.moisRdv}`, correction: { periode: f.moisRdv } } });
    }
    for (const a of f.alertes) if (a.niveau === "ATTENTION") r.push({ feuille: f, texte: a.texte });
    const memeCase = parCase.get(cleCase(f)) ?? [];
    if (memeCase.length > 1) {
      const autres = memeCase.filter((x) => x.id !== f.id).map((x) => nomCourt(x.chemin)).join(", ");
      r.push({ feuille: f, texte: `Deux fichiers pour la même période (avec ${autres}) : leurs lignes s'additionnent`, action: { nom: "Ignorer celui-ci", correction: { ignoree: true } } });
    }
  }
  return r;
}
