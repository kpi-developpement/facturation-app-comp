import { euros } from "@/lib/format";
import type { Eps, Source, Statut } from "@/lib/types";

export function valeurs(e: Eps, s: Source): { statut: Statut; nb: number; total: number | null; periodes: string[] } {
  if (s === "KYNTUS") return { statut: e.kStatut, nb: e.kNb, total: e.kTotal, periodes: e.kPeriodes };
  if (s === "GRINGOTTS") return { statut: e.gStatut, nb: e.gNb, total: e.gTotal, periodes: e.gPeriodes };
  return { statut: e.sStatut, nb: e.sNb, total: e.sTotal, periodes: e.sPeriodes };
}

/** Un EPS dans une source : le même brin que sur la planche, avec le montant et la période. */
export function CelluleSource({ e, source }: { e: Eps; source: Source }) {
  const v = valeurs(e, source);
  const etat = { PRESENT: v.nb > 1 ? "double" : "", MANQUANT: "coupe", AUTRE_TYPE: "autre", SANS_FICHIER: "sans" }[v.statut];
  return (
    <div role="cell" className={`cellule source-${source} ${etat}`}>
      <i className="brin" aria-hidden="true" />
      {v.statut === "PRESENT" && (
        <>
          <span className="montant">{v.total == null ? "sans montant" : euros(v.total)}</span>
          <span className="periode">{v.periodes.length > 2 ? `${v.periodes[0]} et ${v.periodes.length - 1} autres` : v.periodes.join(", ")}{v.nb > 1 && <b> ×{v.nb}</b>}</span>
        </>
      )}
      {v.statut === "MANQUANT" && <span className="mot">Manque</span>}
      {v.statut === "AUTRE_TYPE" && <span className="mot">En {e.type === "RACC" ? "SAV" : "RACC"}</span>}
      {v.statut === "SANS_FICHIER" && (source === "GRINGOTTS" && e.gVu != null
        ? <><span className="montant">{euros(e.gVu)}</span><span className="periode">lu dans la Synthèse</span></>
        : <span className="mot">Pas de fichier</span>)}
    </div>
  );
}
