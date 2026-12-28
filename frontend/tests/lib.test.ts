import { expect, test } from "vitest";
import { etendue, lienEps } from "@/lib/format";
import { aVerifier } from "@/lib/recap";
import type { DetailInjection, Feuille } from "@/lib/types";

const feuille = (p: Partial<Feuille>): Feuille => ({
  id: 1, fichierId: 1, chemin: "X/FACTURE JUIN.xlsx", nom: "A", role: "CROISEE", source: "KYNTUS", type: "RACC", periode: "2025-M06", periodeLue: "2025-M06",
  moisRdv: "2025-M06", partRdv: 100, ignoree: false, nbLignes: 10, nbRejets: 0, nbSansMontant: 0, total: 0, colonnesNouvelles: [], colonnesAbsentes: [], alertes: [], remplace: null, ...p,
});
const detail = (...feuilles: Feuille[]): DetailInjection => ({ injection: { id: 1, statut: "A_VALIDER", message: null }, fichiers: [], feuilles });

test("un mois sans fichier reste visible", () => {
  expect(etendue(["2026-M02", "2025-M11"])).toEqual(["2025-M11", "2025-M12", "2026-M01", "2026-M02"]);
});
test("rien à vérifier quand tout colle", () => expect(aVerifier(detail(feuille({})))).toEqual([]));
test("la contradiction de DATE_RDV propose le bon mois", () => {
  const [p] = aVerifier(detail(feuille({ moisRdv: "2026-M06", partRdv: 97 })));
  expect(p.action).toEqual({ nom: "Utiliser 2026-M06", correction: { periode: "2026-M06" } });
});
test("quelques RDV du mois d'avant ne sont pas une contradiction", () => {
  expect(aVerifier(detail(feuille({ moisRdv: "2025-M05", partRdv: 40 })))).toEqual([]);
});
test("deux fichiers pour la même période sont signalés tous les deux", () => {
  expect(aVerifier(detail(feuille({ id: 1 }), feuille({ id: 2, chemin: "X/copie.xlsx" })))).toHaveLength(2);
  expect(aVerifier(detail(feuille({ id: 1 }), feuille({ id: 2, ignoree: true })))).toHaveLength(1);
});
test("les liens sautent les filtres vides", () => expect(lienEps({ type: "SAV", q: undefined })).toBe("/eps?type=SAV"));
