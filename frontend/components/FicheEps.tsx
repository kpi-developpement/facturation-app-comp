"use client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { categorie, euros, NOM_SOURCE, SOURCES } from "@/lib/format";
import type { Eps, Fiche } from "@/lib/types";
import { CelluleSource } from "./CelluleSource";
import { Erreur } from "./Etat";

function VerdictFiche({ croisement }: { croisement: Eps[] }) {
  const dansTechnow = croisement.some((c) => c.kNb > 0);
  if (!dansTechnow) return null;
  const dansSynthese = croisement.some((c) => c.sNb > 0);
  const chezGringotts = croisement.some((c) => c.gNb > 0);
  const periodesG = [...new Set(croisement.flatMap((c) => c.gPeriodes))];
  const periodesS = [...new Set(croisement.flatMap((c) => c.sPeriodes))];
  const periodesK = [...new Set(croisement.flatMap((c) => c.kPeriodes))];
  const sansFichierG = croisement.every((c) => c.gStatut === "SANS_FICHIER");

  if (dansSynthese) {
    return (
      <div className="diagnostic-fiche diag-ras">
        <strong>RAS — Intervention trouvée dans la Synthèse (Payée)</strong>
        <p>
          Réalisée par Technow ({periodesK.join(", ")}) et présente dans la Synthèse ({periodesS.join(", ")}). Rien à réclamer sur l’existence du dossier.
        </p>
      </div>
    );
  }
  if (chezGringotts) {
    return (
      <div className="diagnostic-fiche diag-gringotts">
        <strong>Non payée dans Synthèse — Localisée dans Gringotts ({periodesG.join(", ")})</strong>
        <p>
          Présente dans Technow ({periodesK.join(", ")}) mais absente de toutes les Synthèses. Le dossier est bien présent chez Gringotts sur la période <b>{periodesG.join(", ")}</b>.
        </p>
      </div>
    );
  }
  return (
    <div className="diagnostic-fiche diag-alerte">
      <strong>
        {sansFichierG
          ? "Absente de Synthèse — Aucun fichier Gringotts pour cette période"
          : "Introuvable — Absente à la fois de Synthèse et de Gringotts"}
      </strong>
      <p>
        {sansFichierG
          ? `Dossier présent uniquement chez Technow (${periodesK.join(", ")}). Il n’est dans aucune Synthèse et aucun fichier Gringotts n’est injecté pour vérifier ce type.`
          : `Ce dossier Technow (${periodesK.join(", ")}) n’existe ni dans la Synthèse ni dans les fichiers Gringotts injectés.`}
      </p>
    </div>
  );
}

export function FicheEps({ eps, fermer }: { eps: string; fermer: () => void }) {
  const { data: f, error, refetch } = useQuery({
    queryKey: ["fiche", eps],
    queryFn: () => api<Fiche>("GET", `/api/eps/${encodeURIComponent(eps)}`),
  });
  const titre = useRef<HTMLHeadingElement>(null);
  const [copie, setCopie] = useState(false);

  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null;
    titre.current?.focus();
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") fermer();
    };
    window.addEventListener("keydown", touche);
    return () => {
      window.removeEventListener("keydown", touche);
      avant?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => setCopie(false), [eps]);

  return (
    <>
      <div className="voile-fiche" aria-hidden="true" onClick={fermer} />
      <aside className="fiche" role="dialog" aria-labelledby="fiche-titre">
        <header>
          <h2 id="fiche-titre" ref={titre} tabIndex={-1}>{eps}</h2>
          <button type="button" onClick={() => navigator.clipboard?.writeText(eps).then(() => setCopie(true))}>
            {copie ? "Copié" : "Copier"}
          </button>
          <button type="button" onClick={fermer}>Fermer</button>
        </header>
        {error && <Erreur erreur={error} refaire={refetch} />}
        {!f && !error && <div className="attente" role="status">Chargement…</div>}
        {f && f.lignes.length === 0 && <p style={{ marginTop: 18 }}>Cet EPS n’est dans aucun fichier injecté.</p>}
        {f && f.croisement.length > 0 && <VerdictFiche croisement={f.croisement} />}
        {f?.croisement.map((c) => (
          <section key={c.type}>
            <h3>{c.type}</h3>
            <div className="trio" role="table" aria-label={`${c.type} dans les trois sources`}>
              <div role="row">
                {SOURCES.map((s) => (
                  <div key={s} className="colonne">
                    <span className={`nom source-${s}`}>{NOM_SOURCE[s]}</span>
                    <CelluleSource e={c} source={s} />
                  </div>
                ))}
              </div>
            </div>
          </section>
        ))}
        {f && f.anomalies.length > 0 && (
          <section>
            <h3>Ce qui ne va pas</h3>
            <ul className="soucis">
              {f.anomalies.map((a, i) => (
                <li key={i}>
                  <span className={`etiquette ton-${categorie(a.categorie).ton}`}>{categorie(a.categorie).court}</span>{" "}
                  {a.type}. {a.detail}
                </li>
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
                  <span className="ou">
                    {l.chemin.split("/").at(-1)}, {l.feuille === "CSV" ? "" : `feuille ${l.feuille}, `}ligne {l.num}
                    {l.etat ? `, ${l.etat}` : ""}
                  </span>
                  {l.remarque && <span className="remarque">{l.remarque}</span>}
                </summary>
                <dl>
                  {Object.entries(l.donnees).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v === true ? "Oui" : v === false ? "Non" : String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            ))}
          </section>
        )}
      </aside>
    </>
  );
}
