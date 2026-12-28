"use client";
import Link from "next/link";
import { useMemo } from "react";
import { etendue, eurosRonds, lienEps, lirePeriode, nombre, NOM_SOURCE, SOURCES } from "@/lib/format";
import type { Source, Tableau, TypeInter } from "@/lib/types";

type Case = { lignes: number; total: number; manquants: number; doublons: number };

/**
 * La planche : un brin par source, un mois par colonne. Le brin est continu quand le fichier est là,
 * coupé en rouge quand des EPS y manquent, doublé quand il y a des doublons, en pointillé sans fichier.
 */
export function Planche({ tableau }: { tableau: Tableau }) {
  const { mois, cases } = useMemo(() => {
    const m = new Map<string, Case>();
    const cle = (s: string, t: string, p: string) => `${s}|${t}|${p}`;
    for (const c of tableau.cases) m.set(cle(c.source, c.type, c.periode), { lignes: c.lignes, total: c.total, manquants: 0, doublons: 0 });
    for (const a of tableau.anomalies) {
      const c = m.get(cle(a.source, a.type, a.periode));
      if (!c) continue;
      if (a.categorie === "MANQUANT") c.manquants += a.nb;
      if (a.categorie === "DOUBLON") c.doublons += a.nb;
    }
    return { mois: etendue(tableau.cases.map((c) => c.periode)), cases: m };
  }, [tableau]);

  return (
    <div className="planche-cadre" tabIndex={0} role="region" aria-label="Lignes, manquants et doublons par source et par mois">
      <table className="planche" style={{ width: 128 + mois.length * 78 }}>
        <thead>
          <tr>
            <td />
            {mois.map((p, i) => {
              const { mois: nom, annee } = lirePeriode(p);
              const nouvelle = i === 0 || p.endsWith("M01");
              return <th key={p} scope="col" className={nouvelle ? "annee" : undefined}>{nouvelle && <b>{annee}</b>}<span>{nom}</span></th>;
            })}
          </tr>
        </thead>
        {(["RACC", "SAV"] as TypeInter[]).map((type) => (
          <tbody key={type}>
            {SOURCES.map((s, i) => (
              <tr key={s} className={`source-${s}`}>
                <th scope="row">{i === 0 && <b>{type}</b>}<span>{NOM_SOURCE[s]}</span></th>
                {mois.map((p) => <CasePlanche key={p} source={s} type={type} periode={p} c={cases.get(`${s}|${type}|${p}`)} />)}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function CasePlanche({ source, type, periode, c }: { source: Source; type: TypeInter; periode: string; c?: Case }) {
  if (!c) return <td className="sans"><i className="brin" /><span className="cache">pas de fichier</span></td>;
  const etat = [c.manquants && "coupe", c.doublons && "double"].filter(Boolean).join(" ");
  const f = { source, type, periode };
  return (
    <td className={etat}>
      <i className="brin" aria-hidden="true" />
      <Link className="lignes" href={lienEps({ ...f, categorie: "TOUS" })} title={`${nombre(c.lignes)} lignes, ${eurosRonds(c.total)}`}>{nombre(c.lignes)}</Link>
      <span className="marques">
        {c.manquants > 0 && <Link className="m-manque" href={lienEps({ ...f, categorie: "MANQUANT" })} title={`${c.manquants} EPS manquent ici`}>−{nombre(c.manquants)}<span className="cache"> manquants</span></Link>}
        {c.doublons > 0 && <Link className="m-double" href={lienEps({ ...f, categorie: "DOUBLON" })} title={`${c.doublons} doublons`}>×{nombre(c.doublons)}<span className="cache"> doublons</span></Link>}
      </span>
    </td>
  );
}

export function LegendePlanche() {
  return (
    <ul className="legende">
      <li><i className="brin" />fichier présent</li>
      <li className="coupe"><i className="brin" />des EPS manquent</li>
      <li className="double"><i className="brin" />des doublons</li>
      <li className="sans"><i className="brin" />pas de fichier, rien n’est compté comme manquant</li>
    </ul>
  );
}
