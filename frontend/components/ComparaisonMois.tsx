"use client";
import { euros, etendue, eurosRonds, lirePeriode, nombre } from "@/lib/format";
import type { Mois, StatutIntervention } from "@/lib/types";

/**
 * Analytique par période : Technow (attendu) contre Synthèse (RAS / payé) et ventilation
 * des non-payés entre Gringotts (localisés) et introuvables (ni Synthèse, ni Gringotts).
 */
export function ComparaisonMois({
  mois,
  statut,
  periode,
  choisir,
}: {
  mois: Mois[];
  statut: StatutIntervention;
  periode: string;
  choisir: (periode: string, statut: StatutIntervention) => void;
}) {
  const parPeriode = new Map(mois.map((m) => [m.periode, m]));
  const max = Math.max(1, ...mois.map((m) => m.technow));
  const somme = (k: Exclude<keyof Mois, "periode">) => mois.reduce((n, m) => n + (Number(m[k]) || 0), 0);
  const sansFeuille = somme("sansSynthese") > 0;
  const totalTechnow = somme("technow");
  const totalRas = somme("dansSynthese");
  const tauxGlobal = totalTechnow > 0 ? Math.round((totalRas / totalTechnow) * 100) : 0;

  return (
    <>
      <div className="defile">
        <table className="mois">
          <thead>
            <tr>
              <th>Période</th>
              <th className="n">Technow</th>
              <th className="n">RAS Synthèse</th>
              <th aria-label="Répartition visuelle">Flux</th>
              <th className="n">Perdues</th>
              <th className="n">dont à 0 €</th>
              <th className="n">Montant perdu</th>
              {sansFeuille && <th className="n">Sans feuille</th>}
            </tr>
          </thead>
          <tbody>
            <tr className={`total ${periode ? "" : "choisi"}`} onClick={() => choisir("", statut)}>
              <th scope="row">
                <button
                  type="button"
                  className="lien"
                  aria-pressed={!periode}
                  onClick={(e) => {
                    e.stopPropagation();
                    choisir("", statut);
                  }}
                >
                  Toutes
                </button>
                <span className="mois-sous">{tauxGlobal} % RAS</span>
              </th>
              <td className="n">
                {nombre(totalTechnow)}
                <span className="mois-sous">{eurosRonds(somme("montantTechnow"))}</span>
              </td>
              <td className="n ras-col">
                {nombre(totalRas)}
                <span className="mois-sous">{eurosRonds(somme("montantSynthese"))}</span>
              </td>
              <td />
              <td className="n perdu">{nombre(somme("perdues"))}</td>
              <td className="n zero">{nombre(somme("perduesZero"))}</td>
              <td className="n">{eurosRonds(somme("montantPerdu"))}</td>
              {sansFeuille && <td className="n sans-feuille">{nombre(somme("sansSynthese"))}</td>}
            </tr>
            {etendue(mois.map((m) => m.periode)).map((p) => {
              const m = parPeriode.get(p);
              const { mois: nom, annee } = lirePeriode(p);
              if (!m) {
                return (
                  <tr key={p} className="absent">
                    <th scope="row">{p}</th>
                    <td colSpan={sansFeuille ? 7 : 6}>Rien dans Technow pour {nom} {annee}</td>
                  </tr>
                );
              }
              const part = (n: number) => `${(n / max) * 100}%`;
              // Un mois où tout est sans feuille n'a pas « 0 perdue » : on n'en sait rien.
              const jugeable = m.perdues > 0 || m.dansSynthese > 0 || !m.sansSynthese;
              const prochainStatut: StatutIntervention =
                statut === "DANS_SYNTHESE" || statut === "TOUT"
                  ? statut
                  : jugeable
                    ? "PERDUE"
                    : "SANS_SYNTHESE";
              const gLoc = m.perduesGringotts ?? 0;
              const gAbs = m.perduesNiSyntheseNiGringotts ?? Math.max(0, m.perdues - gLoc);

              return (
                <tr
                  key={p}
                  className={periode === p ? "choisi" : undefined}
                  onClick={() => choisir(periode === p ? "" : p, prochainStatut)}
                  title={`${nom} ${annee} — Attendu Technow : ${euros(m.montantTechnow)} | Payé Synthèse (RAS) : ${euros(m.montantSynthese)} | Chez Gringotts : ${nombre(gLoc)} | Ni Synthèse ni Gringotts : ${nombre(gAbs)}`}
                >
                  <th scope="row">
                    <button type="button" className="lien" aria-pressed={periode === p} title={`${nom} ${annee}`}>
                      {p}
                    </button>
                    <span className="mois-sous">{nom} {annee}</span>
                  </th>
                  <td className="n">{nombre(m.technow)}</td>
                  <td className="n ras-col">{nombre(m.dansSynthese)}</td>
                  <td className="barre" aria-hidden="true">
                    <span>
                      {m.dansSynthese > 0 && <i className="b-synthese" style={{ width: part(m.dansSynthese) }} />}
                      {gLoc > 0 && <i className="b-gringotts" style={{ width: part(gLoc) }} />}
                      {gAbs > 0 && <i className="b-perdue" style={{ width: part(gAbs) }} />}
                      {m.sansSynthese > 0 && <i className="b-sans" style={{ width: part(m.sansSynthese) }} />}
                    </span>
                  </td>
                  <td className="n perdu">{jugeable ? nombre(m.perdues) : ""}</td>
                  <td className="n zero">{m.perduesZero > 0 ? nombre(m.perduesZero) : ""}</td>
                  <td className="n">{m.perdues > 0 && eurosRonds(m.montantPerdu)}</td>
                  {sansFeuille && (
                    <td className="n sans-feuille">
                      {m.sansSynthese > 0 && (
                        <button
                          type="button"
                          className="lien"
                          title={`${nombre(m.sansSynthese)} interventions, ${euros(m.montantSansSynthese)} : pas de feuille de Synthèse, donc pas comptées comme perdues`}
                          onClick={(e) => {
                            e.stopPropagation();
                            choisir(p, "SANS_SYNTHESE");
                          }}
                        >
                          {nombre(m.sansSynthese)}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mini-legende-mois" aria-hidden="true">
        <span><i style={{ background: "var(--synthese)" }} />RAS (Dans Synthèse)</span>
        <span><i style={{ background: "var(--gringotts)" }} />Non payé · Chez Gringotts</span>
        <span><i style={{ background: "var(--manque)" }} />Ni Synthèse · Ni Gringotts</span>
        {sansFeuille && <span><i style={{ background: "#b4c5d8" }} />Mois sans feuille Synthèse</span>}
      </div>
    </>
  );
}
