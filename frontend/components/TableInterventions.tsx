"use client";
import { api } from "@/lib/api";
import { euros, pluriel } from "@/lib/format";
import type { Intervention, PageInterventions } from "@/lib/types";
import { ListeVirtuelle } from "./ListeVirtuelle";

export type FiltreInterventions = Partial<Record<"q" | "type" | "statut" | "periode" | "gringotts" | "montant" | "tri", string>>;

const periodes = (p: string[]) => (p.length > 2 ? `${p[0]} et ${p.length - 1} autres` : p.join(", "));

function BadgeDiagnostic({ i }: { i: Intervention }) {
  if (i.statut === "DANS_SYNTHESE") {
    return (
      <span className="badge-statut statut-ras" title="Présent dans Technow et payé dans la Synthèse — Rien à signaler">
        RAS · Synthèse
      </span>
    );
  }
  if (i.statut === "SANS_SYNTHESE") {
    return (
      <span className="badge-statut statut-attente" title="Ce mois n’a pas encore de feuille de Synthèse injectée">
        Sans feuille Synthèse
      </span>
    );
  }
  if (i.gringotts === "TROUVE") {
    return (
      <span className="badge-statut statut-gringotts" title={`Absent de Synthèse, localisé dans Gringotts (${i.gPeriodes.join(", ")})`}>
        Chez Gringotts · {i.periode}
      </span>
    );
  }
  if (i.gringotts === "ABSENT") {
    return (
      <span className="badge-statut statut-introuvable" title="Dossier Technow introuvable : absent à la fois de Synthèse et de Gringotts">
        Ni Synthèse · Ni Gringotts
      </span>
    );
  }
  return (
    <span className="badge-statut statut-sans-csv" title="Absent de Synthèse et aucun fichier Gringotts injecté pour cette période/type">
      Absent Synthèse · Sans CSV
    </span>
  );
}

export function TableInterventions({
  filtre,
  titre,
  ouvert,
  ouvrir,
}: {
  filtre: FiltreInterventions;
  titre: string;
  ouvert: string | null;
  ouvrir: (eps: string) => void;
}) {
  const vueRas = filtre.statut === "DANS_SYNTHESE";
  const vueTout = filtre.statut === "TOUT";

  return (
    <ListeVirtuelle<Intervention, PageInterventions>
      nom={titre}
      classe="grille-interventions"
      filtre={filtre}
      charger={(page) => api("POST", `/api/interventions?page=${page}`, filtre)}
      cle={(i) => i.eps}
      ouverte={(i) => i.eps === ouvert}
      ouvrir={(i) => ouvrir(i.eps)}
      resume={(p) => (
        <>
          <b>{titre}</b> : {pluriel(p.total, "intervention")}
          {p.montant ? `, ${euros(p.montant)}` : ""}
        </>
      )}
      entetes={
        <>
          <div role="columnheader">EPS</div>
          <div role="columnheader">Type</div>
          <div role="columnheader">Diagnostic</div>
          <div role="columnheader">Période</div>
          <div role="columnheader" className={vueRas ? "source-SYNTHESE" : "source-GRINGOTTS"}>
            {vueRas ? "Payé Synthèse" : vueTout ? "Synthèse / Gringotts" : "Où dans Gringotts"}
          </div>
          <div role="columnheader" className="source-KYNTUS">Attendu Technow</div>
        </>
      }
      cellules={(i) => (
        <>
          <div role="cell">
            <button type="button" className="eps">{i.eps}</button>
          </div>
          <div role="cell">
            <span className="badge-type">{i.types.join(", ")}</span>
          </div>
          <div role="cell">
            <BadgeDiagnostic i={i} />
          </div>
          <div role="cell" className="retenue">
            <b>{i.periode}</b>
            <span className={i.origine === "TECHNOW" ? "source-KYNTUS" : "source-GRINGOTTS"}>
              selon {i.origine === "TECHNOW" ? "Technow" : "Gringotts"}
            </span>
          </div>
          {i.statut === "DANS_SYNTHESE" ? (
            <div role="cell" className={`cellule source-SYNTHESE ${(i.sPeriodes?.length ?? 0) > 1 ? "double" : ""}`}>
              <i className="brin" aria-hidden="true" />
              <span className="montant">{i.sTotal == null ? "0,00 €" : euros(i.sTotal)}</span>
              <span className="periode">{periodes(i.sPeriodes ?? [])}</span>
            </div>
          ) : (
            <div
              role="cell"
              className={`cellule source-GRINGOTTS ${{ TROUVE: i.gPeriodes.length > 1 ? "double" : "", ABSENT: "coupe", SANS_FICHIER: "sans" }[i.gringotts]}`}
            >
              <i className="brin" aria-hidden="true" />
              {i.gringotts === "TROUVE" ? (
                <>
                  <span className="montant">{i.gTotal == null ? "sans montant" : euros(i.gTotal)}</span>
                  <span className="periode">{periodes(i.gPeriodes)}</span>
                </>
              ) : (
                <span className="mot">{i.gringotts === "ABSENT" ? "Absent de Gringotts" : "Pas de fichier"}</span>
              )}
            </div>
          )}
          <div role="cell" className={`cellule source-KYNTUS ${i.kNb > 1 ? "double" : ""}`}>
            <i className="brin" aria-hidden="true" />
            <span className="montant">{i.kTotal == null ? "sans montant" : euros(i.kTotal)}</span>
            <span className="periode">
              {periodes(i.kPeriodes)}
              {i.kNb > 1 && <b> ×{i.kNb}</b>}
            </span>
          </div>
        </>
      )}
    />
  );
}
