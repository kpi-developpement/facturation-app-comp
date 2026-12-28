"use client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { categorie, euros, NOM_SOURCE, SOURCES } from "@/lib/format";
import type { Fiche } from "@/lib/types";
import { CelluleSource } from "./CelluleSource";
import { Erreur } from "./Etat";

export function FicheEps({ eps, fermer }: { eps: string; fermer: () => void }) {
  const { data: f, error, refetch } = useQuery({ queryKey: ["fiche", eps], queryFn: () => api<Fiche>("GET", `/api/eps/${encodeURIComponent(eps)}`) });
  const titre = useRef<HTMLHeadingElement>(null);
  const [copie, setCopie] = useState(false);

  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null;
    titre.current?.focus();
    const touche = (e: KeyboardEvent) => { if (e.key === "Escape") fermer(); };
    window.addEventListener("keydown", touche);
    return () => { window.removeEventListener("keydown", touche); avant?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => setCopie(false), [eps]);

  return (
    <aside className="fiche" role="dialog" aria-labelledby="fiche-titre">
      <header>
        <h2 id="fiche-titre" ref={titre} tabIndex={-1}>{eps}</h2>
        <button type="button" onClick={() => navigator.clipboard?.writeText(eps).then(() => setCopie(true))}>{copie ? "Copié" : "Copier"}</button>
        <button type="button" onClick={fermer}>Fermer</button>
      </header>
      {error && <Erreur erreur={error} refaire={refetch} />}
      {!f && !error && <div className="attente" role="status">Chargement…</div>}
      {f && f.lignes.length === 0 && <p>Cet EPS n’est dans aucun fichier injecté.</p>}
      {f?.croisement.map((c) => (
        <section key={c.type}>
          <h3>{c.type}</h3>
          <div className="trio" role="table" aria-label={`${c.type} dans les trois sources`}>
            <div role="row">
              {SOURCES.map((s) => <div key={s} className="colonne"><span className={`nom source-${s}`}>{NOM_SOURCE[s]}</span><CelluleSource e={c} source={s} /></div>)}
            </div>
          </div>
        </section>
      ))}
      {f && f.anomalies.length > 0 && (
        <section>
          <h3>Ce qui ne va pas</h3>
          <ul className="soucis">
            {f.anomalies.map((a, i) => (
              <li key={i}><span className={`etiquette ton-${categorie(a.categorie).ton}`}>{categorie(a.categorie).court}</span> {a.type}. {a.detail}</li>
            ))}
          </ul>
        </section>
      )}
      {f && f.lignes.length > 0 && (
        <section>
          <h3>Lignes dans les fichiers</h3>
          {f.lignes.map((l) => (
            <details key={`${l.chemin}${l.feuille}${l.num}`} className={`ligne source-${l.source}`}>
              <summary>
                <b>{NOM_SOURCE[l.source]} {l.type} {l.periode}</b>
                <span className="montant">{l.total == null ? "sans montant" : euros(l.total)}</span>
                <span className="ou">{l.chemin.split("/").at(-1)}, {l.feuille === "CSV" ? "" : `feuille ${l.feuille}, `}ligne {l.num}{l.etat ? `, ${l.etat}` : ""}</span>
                {l.remarque && <span className="remarque">{l.remarque}</span>}
              </summary>
              <dl>{Object.entries(l.donnees).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v === true ? "Oui" : v === false ? "Non" : String(v)}</dd></div>)}</dl>
            </details>
          ))}
        </section>
      )}
    </aside>
  );
}
