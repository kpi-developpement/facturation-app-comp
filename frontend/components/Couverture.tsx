import { etendue, lirePeriode, nombre, NOM_SOURCE, SOURCES } from "@/lib/format";
import { cleCase, utilisees } from "@/lib/recap";
import type { DetailInjection, TypeInter } from "@/lib/types";

/** Avant de valider : quels mois sont là, lesquels manquent. */
export function Couverture({ d }: { d: DetailInjection }) {
  const fs = utilisees(d).filter((f) => f.periode && f.type);
  const mois = etendue(fs.map((f) => f.periode!));
  const parCase = new Map<string, number>();
  for (const f of fs) parCase.set(cleCase(f), (parCase.get(cleCase(f)) ?? 0) + f.nbLignes);
  return (
    <div className="planche-cadre" tabIndex={0} role="region" aria-label="Fichiers reçus par source et par mois">
      <table className="planche" style={{ width: 128 + mois.length * 78 }}>
        <thead><tr><td />{mois.map((p, i) => {
          const nouvelle = i === 0 || p.endsWith("M01");
          return <th key={p} scope="col" className={nouvelle ? "annee" : undefined}>{nouvelle && <b>{lirePeriode(p).annee}</b>}<span>{lirePeriode(p).mois}</span></th>;
        })}</tr></thead>
        {(["RACC", "SAV"] as TypeInter[]).map((t) => (
          <tbody key={t}>{SOURCES.map((s, i) => (
            <tr key={s} className={`source-${s}`}>
              <th scope="row">{i === 0 && <b>{t}</b>}<span>{NOM_SOURCE[s]}</span></th>
              {mois.map((p) => {
                const n = parCase.get(`${s}|${t}|${p}`);
                return n === undefined
                  ? <td key={p} className="sans"><i className="brin" /><span className="cache">pas de fichier</span></td>
                  : <td key={p}><i className="brin" /><span className="lignes">{nombre(n)}</span></td>;
              })}
            </tr>
          ))}</tbody>
        ))}
      </table>
    </div>
  );
}
