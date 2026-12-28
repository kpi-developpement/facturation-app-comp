"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { euros, nombre, NOM_SOURCE, pluriel } from "@/lib/format";
import { aVerifier, nomCourt, utilisees } from "@/lib/recap";
import type { DetailInjection, Feuille } from "@/lib/types";
import { Couverture } from "./Couverture";
import { Erreur } from "./Etat";

type Correction = { periode?: string; type?: string; ignoree?: boolean };

export function Recap({ d, annuler }: { d: DetailInjection; annuler: () => void }) {
  const qc = useQueryClient();
  const relire = () => qc.invalidateQueries({ queryKey: ["injection", d.injection.id] });
  const corriger = useMutation({ mutationFn: ({ id, c }: { id: number; c: Correction }) => api("PATCH", `/api/feuilles/${id}`, c), onSuccess: relire });
  const valider = useMutation({ mutationFn: () => api("POST", `/api/injections/${d.injection.id}/validation`), onSuccess: relire });

  const bonnes = utilisees(d);
  const lignes = bonnes.reduce((n, f) => n + f.nbLignes, 0);
  const incompletes = bonnes.filter((f) => !f.periode || !f.type).length;
  const cases = new Map(bonnes.filter((f) => f.remplace).map((f) => [`${f.source}${f.type}${f.periode}`, f.remplace!]));
  const remplace = [...cases.values()].reduce((a, b) => a + b, 0);
  const points = aVerifier(d);
  const refuses = d.fichiers.filter((f) => f.statut !== "LU");
  const nouvelles = d.feuilles.filter((f) => f.role === "CROISEE" && f.colonnesNouvelles.length);

  return (
    <>
      <div className="titre">
        <h1>{pluriel(lignes, "ligne lue", "lignes lues")} dans {pluriel(bonnes.length, "feuille")}</h1>
        <div className="actions">
          <button type="button" onClick={annuler}>Annuler</button>
          <button type="button" className="bouton" disabled={valider.isPending || !bonnes.length || incompletes > 0} onClick={() => valider.mutate()}>Valider et croiser</button>
        </div>
      </div>
      {incompletes > 0 && <p>Choisis la période et le type de {pluriel(incompletes, "feuille")} avant de valider.</p>}
      {remplace > 0 && <p>{pluriel(remplace, "ligne déjà en base sera remplacée", "lignes déjà en base seront remplacées")} : mêmes sources, mêmes mois.</p>}
      {(valider.error || corriger.error) && <Erreur erreur={valider.error ?? corriger.error} />}
      {d.injection.message && <Erreur erreur={new Error(d.injection.message)} />}

      <section aria-labelledby="couv">
        <h2 id="couv">Ce que l’app a reconnu</h2>
        <Couverture d={d} />
        <p className="discret">En pointillé : aucun fichier pour ce mois. Les EPS n’y seront pas comptés comme manquants.</p>
      </section>

      {points.length > 0 && (
        <section aria-labelledby="verif">
          <h2 id="verif">À vérifier avant de valider</h2>
          <ul className="points">
            {points.map((p, i) => (
              <li key={i}>
                <div><b>{p.feuille.source ? `${NOM_SOURCE[p.feuille.source]} ${p.feuille.type ?? ""}` : nomCourt(p.feuille.chemin)}</b> {p.texte}
                  <span className="discret">{p.feuille.chemin}{p.feuille.nom !== "CSV" && `, feuille ${p.feuille.nom}`}</span></div>
                {p.action && <button type="button" disabled={corriger.isPending} onClick={() => corriger.mutate({ id: p.feuille.id, c: p.action!.correction })}>{p.action.nom}</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {refuses.length > 0 && (
        <section aria-labelledby="refus">
          <h2 id="refus">Fichiers non utilisés</h2>
          <ul className="points">{refuses.map((f) => <li key={f.id}><div><b>{nomCourt(f.chemin)}</b> {f.message}<span className="discret">{f.chemin}</span></div></li>)}</ul>
        </section>
      )}

      {nouvelles.length > 0 && (
        <section aria-labelledby="nouv">
          <h2 id="nouv">Colonnes que l’app ne connaissait pas</h2>
          <p>Elles sont gardées avec chaque ligne, mais ne servent pas au croisement.</p>
          <ul className="points">{nouvelles.map((f) => <li key={f.id}><div><b>{nomCourt(f.chemin)}{f.nom !== "CSV" && `, ${f.nom}`}</b> {f.colonnesNouvelles.join(", ")}</div></li>)}</ul>
        </section>
      )}

      <section aria-labelledby="feuilles">
        <h2 id="feuilles">Les feuilles, une par une</h2>
        <div className="defile">
          <table className="feuilles">
            <thead><tr><th>Fichier</th><th>Feuille</th><th>Source</th><th>Type</th><th>Période</th><th className="n">Lignes</th><th className="n">Total</th><th className="n">Rejets</th><th>Utiliser</th></tr></thead>
            <tbody>
              {d.feuilles.filter((f) => f.role === "CROISEE").map((f) => <LigneFeuille key={f.id} f={f} corriger={(c) => corriger.mutate({ id: f.id, c })} />)}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

const ANNEES = [2024, 2025, 2026, 2027];
const PERIODES = ANNEES.flatMap((a) => Array.from({ length: 12 }, (_, m) => `${a}-M${String(m + 1).padStart(2, "0")}`));

function LigneFeuille({ f, corriger }: { f: Feuille; corriger: (c: Correction) => void }) {
  const nom = `${nomCourt(f.chemin)}, ${f.nom}`;
  return (
    <tr className={f.ignoree ? "ignoree" : `source-${f.source}`}>
      <th scope="row" title={f.chemin}>{nomCourt(f.chemin)}</th>
      <td>{f.nom === "CSV" ? "" : f.nom}</td>
      <td className="nom-source">{f.source && NOM_SOURCE[f.source]}</td>
      <td>
        <select aria-label={`Type de ${nom}`} value={f.type ?? ""} onChange={(e) => corriger({ type: e.target.value })}>
          {!f.type && <option value="">Choisir</option>}<option>RACC</option><option>SAV</option>
        </select>
      </td>
      <td>
        <select aria-label={`Période de ${nom}`} value={f.periode ?? ""} onChange={(e) => corriger({ periode: e.target.value })}>
          {!f.periode && <option value="">Choisir</option>}
          {f.periode && !PERIODES.includes(f.periode) && <option>{f.periode}</option>}
          {PERIODES.map((p) => <option key={p}>{p}</option>)}
        </select>
        {f.periodeLue && f.periode !== f.periodeLue && <span className="discret"> lu {f.periodeLue}</span>}
      </td>
      <td className="n">{nombre(f.nbLignes)}</td>
      <td className="n">{euros(f.total)}</td>
      <td className="n">{f.nbRejets || ""}</td>
      <td><input type="checkbox" aria-label={`Utiliser ${nom}`} checked={!f.ignoree} onChange={(e) => corriger({ ignoree: !e.target.checked })} /></td>
    </tr>
  );
}
