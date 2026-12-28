"use client";
import { euros, etendue, eurosRonds, lirePeriode, nombre } from "@/lib/format";
import type { Mois, StatutIntervention } from "@/lib/types";

/**
 * Technow contre Synthèse, mois par mois. La barre a la longueur de ce que Technow a fait :
 * vert dans la Synthèse, rouge perdu, pointillé quand le mois n'a pas de feuille de Synthèse.
 */
export function ComparaisonMois({ mois, statut, periode, choisir }: {
  mois: Mois[]; statut: StatutIntervention; periode: string; choisir: (periode: string, statut: StatutIntervention) => void;
}) {
  const parPeriode = new Map(mois.map((m) => [m.periode, m]));
  const max = Math.max(1, ...mois.map((m) => m.technow));
  const somme = (k: Exclude<keyof Mois, "periode">) => mois.reduce((n, m) => n + m[k], 0);
  const sansFeuille = somme("sansSynthese") > 0;
  return (
    <div className="defile">
      <table className="mois">
        <thead>
          <tr><th>Période</th><th className="n">Technow</th><th className="n">Dans la Synthèse</th><th aria-label="Part perdue" /><th className="n">Perdues</th><th className="n">dont à 0 €</th><th className="n">Montant perdu</th>{sansFeuille && <th className="n">Sans feuille</th>}</tr>
        </thead>
        <tbody>
          <tr className={`total ${periode ? "" : "choisi"}`}>
            <th scope="row"><button type="button" className="lien" aria-pressed={!periode} onClick={() => choisir("", statut)}>Toutes</button></th>
            <td className="n">{nombre(somme("technow"))}</td><td className="n">{nombre(somme("dansSynthese"))}</td><td />
            <td className="n perdu">{nombre(somme("perdues"))}</td><td className="n zero">{nombre(somme("perduesZero"))}</td><td className="n">{eurosRonds(somme("montantPerdu"))}</td>
            {sansFeuille && <td className="n sans-feuille">{nombre(somme("sansSynthese"))}</td>}
          </tr>
          {etendue(mois.map((m) => m.periode)).map((p) => {
            const m = parPeriode.get(p);
            const { mois: nom, annee } = lirePeriode(p);
            if (!m) return <tr key={p} className="absent"><th scope="row">{p}</th><td colSpan={sansFeuille ? 7 : 6}>Rien dans Technow pour {nom} {annee}</td></tr>;
            const part = (n: number) => `${(n / max) * 100}%`;
            // Un mois où tout est sans feuille n'a pas « 0 perdue » : on n'en sait rien.
            const jugeable = m.perdues > 0 || m.dansSynthese > 0 || !m.sansSynthese;
            return (
              <tr key={p} className={periode === p ? "choisi" : undefined} onClick={() => choisir(periode === p ? "" : p, jugeable ? "PERDUE" : "SANS_SYNTHESE")}>
                <th scope="row"><button type="button" className="lien" aria-pressed={periode === p} title={`${nom} ${annee}`}>{p}</button></th>
                <td className="n">{nombre(m.technow)}</td>
                <td className="n">{nombre(m.dansSynthese)}</td>
                <td className="barre" aria-hidden="true">
                  <span><i className="b-synthese" style={{ width: part(m.dansSynthese) }} />{m.perdues > 0 && <i className="b-perdue" style={{ width: part(m.perdues) }} />}{m.sansSynthese > 0 && <i className="b-sans" style={{ width: part(m.sansSynthese) }} />}</span>
                </td>
                <td className="n perdu">{jugeable ? nombre(m.perdues) : ""}</td>
                <td className="n zero">{m.perduesZero > 0 ? nombre(m.perduesZero) : ""}</td>
                <td className="n">{m.perdues > 0 && eurosRonds(m.montantPerdu)}</td>
                {sansFeuille && (
                  <td className="n sans-feuille">
                    {m.sansSynthese > 0 && (
                      <button type="button" className="lien" title={`${nombre(m.sansSynthese)} interventions, ${euros(m.montantSansSynthese)} : pas de feuille de Synthèse, donc pas comptées comme perdues`}
                        onClick={(e) => { e.stopPropagation(); choisir(p, "SANS_SYNTHESE"); }}>{nombre(m.sansSynthese)}</button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
