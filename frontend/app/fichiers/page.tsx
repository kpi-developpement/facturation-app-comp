"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { Erreur, Vide } from "@/components/Etat";
import { api } from "@/lib/api";
import { euros, nombre, NOM_SOURCE, pluriel } from "@/lib/format";
import { nomCourt } from "@/lib/recap";
import type { Feuille } from "@/lib/types";

export default function Fichiers() {
  const qc = useQueryClient();
  const { data, error, refetch } = useQuery({ queryKey: ["feuilles"], queryFn: () => api<Feuille[]>("GET", "/api/feuilles") });
  const [ouverte, setOuverte] = useState<number | null>(null);
  const toutRelire = () => qc.invalidateQueries();
  const retirer = useMutation({ mutationFn: (id: number) => api("DELETE", `/api/feuilles/${id}`), onSuccess: toutRelire });
  const vider = useMutation({ mutationFn: () => api("DELETE", "/api/donnees"), onSuccess: toutRelire });

  if (error) return <Erreur erreur={error} refaire={refetch} />;
  if (!data) return <div className="attente" role="status">Chargement des fichiers…</div>;
  if (!data.length) return <Vide titre="Aucun fichier dans la base" action={["/injecter", "Injecter un dossier"]} />;
  const occupe = retirer.isPending || vider.isPending;
  return (
    <>
      <div className="titre">
        <h1>{pluriel(data.length, "feuille")} dans la base, {nombre(data.reduce((n, f) => n + f.nbLignes, 0))} lignes</h1>
        <DeuxTemps nom="Vider la base" confirmer="Oui, tout effacer" occupe={occupe} faire={() => vider.mutate()} />
      </div>
      <p>Réinjecter un mois remplace l’ancien. Retirer une feuille relance le croisement sans elle.</p>
      {(retirer.error || vider.error) && <Erreur erreur={retirer.error ?? vider.error} />}
      <div className="defile">
        <table className="feuilles">
          <thead><tr><th>Source</th><th>Type</th><th>Période</th><th>Fichier</th><th className="n">Lignes</th><th className="n">Total</th><th className="n">Lignes rejetées</th><th /></tr></thead>
          <tbody>
            {data.map((f) => (
              <Fragment key={f.id}>
                <tr className={`source-${f.source}`}>
                  <td className="nom-source">{f.source && NOM_SOURCE[f.source]}</td><td>{f.type}</td><td>{f.periode}</td>
                  <th scope="row" title={f.chemin}>{nomCourt(f.chemin)}{f.nom !== "CSV" && <span className="discret"> {f.nom}</span>}</th>
                  <td className="n">{nombre(f.nbLignes)}</td><td className="n">{euros(f.total)}</td>
                  <td className="n">{f.nbRejets > 0 && <button type="button" className="lien" aria-expanded={ouverte === f.id} onClick={() => setOuverte(ouverte === f.id ? null : f.id)}>{nombre(f.nbRejets)}</button>}</td>
                  <td className="n"><DeuxTemps nom="Retirer" confirmer="Oui, retirer" occupe={occupe} faire={() => retirer.mutate(f.id)} /></td>
                </tr>
                {ouverte === f.id && <tr><td colSpan={8}><Rejets id={f.id} /></td></tr>}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Rejets({ id }: { id: number }) {
  const { data } = useQuery({ queryKey: ["rejets", id], queryFn: () => api<{ num: number; valeur: string; raison: string }[]>("GET", `/api/feuilles/${id}/rejets`) });
  return <ul className="rejets">{data?.map((r) => <li key={r.num}>Ligne {r.num} : « {r.valeur} ». {r.raison}.</li>)}</ul>;
}

/** Un premier clic arme, le deuxième agit. Quitter le bouton désarme. */
function DeuxTemps({ nom, confirmer, faire, occupe }: { nom: string; confirmer: string; faire: () => void; occupe: boolean }) {
  const [arme, setArme] = useState(false);
  return (
    <button type="button" className={arme ? "danger" : undefined} disabled={occupe} onBlur={() => setArme(false)}
      onClick={() => { if (arme) { setArme(false); faire(); } else setArme(true); }}>{arme ? confirmer : nom}</button>
  );
}
