"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Erreur, Vide } from "@/components/Etat";
import { LegendePlanche, Planche } from "@/components/Planche";
import { api } from "@/lib/api";
import { categorie, euros, eurosRonds, lienEps, nombre, NOM_SOURCE, pluriel } from "@/lib/format";
import type { EcartFrequent, Tableau } from "@/lib/types";

export default function Croisement() {
  const { data: t, error, refetch } = useQuery({ queryKey: ["tableau"], queryFn: () => api<Tableau>("GET", "/api/tableau") });
  if (error) return <Erreur erreur={error} refaire={refetch} />;
  if (!t) return <div className="attente" role="status">Chargement du croisement…</div>;
  if (!t.nbEps) {
    return (
      <Vide titre="Aucune facture injectée pour l’instant" action={["/injecter", "Injecter un dossier"]}>
        Envoie le dossier du projet, ou son ZIP, avec les factures Kyntus RACC et SAV, Gringotts et les Synthèses.
      </Vide>
    );
  }
  const touches = t.nbEps - t.nbEpsPropres;
  return (
    <>
      <div className="titre">
        <h1>{pluriel(touches, "EPS a", "EPS ont")} une anomalie sur {nombre(t.nbEps)}</h1>
        <Link className="bouton" href="/eps">Voir les anomalies</Link>
      </div>

      <section aria-labelledby="planche">
        <h2 id="planche">Par source et par mois</h2>
        <Planche tableau={t} />
        <LegendePlanche />
      </section>

      <div className="deux">
        <section aria-labelledby="bilans">
          <h2 id="bilans">Par anomalie</h2>
          <table className="bilans">
            <thead><tr><th>Anomalie</th><th className="n">EPS</th><th className="n">dont à 0 €</th><th className="n">Montant</th></tr></thead>
            <tbody>
              {t.bilans.map((b) => (
                <tr key={b.categorie} className={b.nb ? `ton-${categorie(b.categorie).ton}` : "zero"}>
                  <th scope="row">
                    {b.nb ? <Link href={lienEps({ categorie: b.categorie })}>{b.libelle}</Link> : b.libelle}
                    <p>{b.explication}</p>
                  </th>
                  <td className="n fort">{nombre(b.nb)}</td>
                  <td className="n">{nombre(b.nb - b.nbAvecMontant)}</td>
                  <td className="n">{eurosRonds(b.montant)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <div>
          <section aria-labelledby="ou">
            <h2 id="ou">Où il manque des EPS</h2>
            {t.manquants.length === 0 ? <p>Aucun EPS manquant.</p> : (
              <table className="simple">
                <tbody>
                  {t.manquants.map((m) => (
                    <tr key={m.source + m.type} className={`source-${m.source}`}>
                      <th scope="row"><Link href={lienEps({ categorie: "MANQUANT", source: m.source, type: m.type })}>{NOM_SOURCE[m.source]} {m.type}</Link></th>
                      <td className="n fort">{nombre(m.nb)}</td>
                      <td className="n">{eurosRonds(m.montant)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <Frequents />
        </div>
      </div>
    </>
  );
}

const PAIRES: Record<string, string> = {
  KYNTUS_SYNTHESE: "Kyntus − Synthèse", KYNTUS_GRINGOTTS: "Kyntus − Gringotts", GRINGOTTS_SYNTHESE: "Gringotts − Synthèse",
};

function Frequents() {
  const { data } = useQuery({ queryKey: ["frequents"], queryFn: () => api<EcartFrequent[]>("GET", "/api/ecarts/frequents") });
  if (!data?.length) return null;
  return (
    <section aria-labelledby="freq">
      <h2 id="freq">Écarts qui reviennent</h2>
      <p>Le même écart sur beaucoup d’EPS vient souvent d’une règle de prix, pas d’erreurs séparées.</p>
      <table className="simple">
        <tbody>
          {data.map((e) => (
            <tr key={e.paire + e.ecart}>
              <th scope="row">{PAIRES[e.paire]}</th>
              <td className="n fort">{e.ecart > 0 ? "+" : ""}{euros(e.ecart)}</td>
              <td className="n">{pluriel(e.nb, "EPS", "EPS")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
