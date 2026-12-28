"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { BoutonExport } from "@/components/BoutonExport";
import { ComparaisonMois } from "@/components/ComparaisonMois";
import { Erreur, Vide } from "@/components/Etat";
import { FicheEps } from "@/components/FicheEps";
import { TableInterventions, type FiltreInterventions } from "@/components/TableInterventions";
import { api } from "@/lib/api";
import { euros, nombre, pluriel } from "@/lib/format";
import { ecrireRecherche, lireRecherche } from "@/lib/recherche";
import type { Comparaison, EtatGringotts, StatutIntervention } from "@/lib/types";
import { useFiltres } from "@/lib/useFiltres";

const CLES = ["q", "type", "statut", "periode", "gringotts", "montant", "tri"] as const;
const GRINGOTTS: [EtatGringotts, string][] = [["TROUVE", "Trouvées chez Gringotts"], ["ABSENT", "Absentes de Gringotts"], ["SANS_FICHIER", "Pas de fichier Gringotts"]];

export default function InterventionsPerdues() {
  const { f, fiche, changer } = useFiltres(CLES);
  const statut = (f.statut || "PERDUE") as StatutIntervention;
  const filtre = useMemo(() => {
    const r: FiltreInterventions = {};
    for (const k of CLES) if (f[k]) r[k] = f[k];
    if (f.q) r.q = lireRecherche(f.q);
    return r;
  }, [f]);
  // La comparaison par mois ne dépend ni du mois choisi, ni du tri, ni de la liste affichée.
  const { q, type, gringotts, montant } = filtre;
  const commun = { q, type, gringotts, montant };
  const { data: c, error, refetch } = useQuery({
    queryKey: ["comparaison", commun], placeholderData: keepPreviousData,
    queryFn: () => api<Comparaison>("POST", "/api/interventions/comparaison", commun),
  });

  if (error) return <Erreur erreur={error} refaire={refetch} />;
  if (!c) return <div className="attente" role="status">Chargement de la comparaison…</div>;
  if (c.vide) {
    return (
      <Vide titre="Aucune facture Technow injectée pour l’instant" action={["/injecter", "Injecter un dossier"]}>
        Envoie le dossier du projet, ou son ZIP, avec les factures Kyntus RACC et SAV, Gringotts et les Synthèses.
      </Vide>
    );
  }
  const somme = (k: "technow" | "dansSynthese" | "perdues" | "perduesZero" | "montantPerdu" | "sansSynthese") => c.mois.reduce((n, m) => n + m[k], 0);
  const perdues = somme("perdues"), sans = somme("sansSynthese");
  const actifs = f.q || f.type || f.gringotts || f.montant || f.periode;
  const quoi = statut === "PERDUE" ? "Perdues" : "Sans feuille de Synthèse";

  return (
    <>
      <div className="titre">
        <h1>{pluriel(perdues, "intervention perdue", "interventions perdues")}, {euros(somme("montantPerdu"))}</h1>
        <BoutonExport chemin="/api/interventions/export" filtre={{ ...filtre, statut }} />
      </div>
      <p className="chapeau">
        Faites par Technow et absentes de toutes les Synthèses{somme("perduesZero") > 0 && <>, dont {nombre(somme("perduesZero"))} à 0 €</>}. Sur {pluriel(somme("technow"), "intervention")} Technow, {nombre(somme("dansSynthese"))} sont dans une Synthèse.
        {sans > 0 && <> {pluriel(sans, "autre tombe", "autres tombent")} dans un mois sans feuille de Synthèse et {sans > 1 ? "ne sont pas comptées" : "n’est pas comptée"} ici.</>}
      </p>

      <div className="filtres">
        <Chercher valeur={f.q ? lireRecherche(f.q) : ""} changer={(v) => changer({ q: ecrireRecherche(v) })} />
        <label>Type
          <select value={f.type} onChange={(e) => changer({ type: e.target.value })}><option value="">RACC et SAV</option><option>RACC</option><option>SAV</option></select>
        </label>
        <label>Gringotts
          <select value={f.gringotts} onChange={(e) => changer({ gringotts: e.target.value })}>
            <option value="">Toutes</option>
            {GRINGOTTS.map(([id, nom]) => <option key={id} value={id}>{nom} ({nombre(c.perdues.find((x) => x.gringotts === id)?.nb ?? 0)})</option>)}
          </select>
        </label>
        <label>Montant Technow
          <select value={f.montant} onChange={(e) => changer({ montant: e.target.value })}>
            <option value="">Tous</option><option value="AVEC">Avec un montant</option><option value="ZERO">À 0 € ou sans montant</option>
          </select>
        </label>
        <label>Trier par
          <select value={f.tri || "montant"} onChange={(e) => changer({ tri: e.target.value === "montant" ? "" : e.target.value })}>
            <option value="montant">Montant Technow</option><option value="periode">Période, ancienne d’abord</option><option value="periodeDesc">Période, récente d’abord</option><option value="eps">Numéro EPS</option>
          </select>
        </label>
        {actifs && <button type="button" onClick={() => changer({ q: "", type: "", gringotts: "", montant: "", periode: "" })}>Enlever les filtres</button>}
      </div>

      <div className="perdues">
        <section aria-label="Comparaison par mois">
          <ComparaisonMois mois={c.mois} statut={statut} periode={f.periode} choisir={(periode, s) => changer({ periode, statut: s === "PERDUE" ? "" : s })} />
          <Regles />
        </section>
        <section aria-label="Liste des interventions">
          {(sans > 0 || statut === "SANS_SYNTHESE") && (
            <div className="onglets" role="group" aria-label="Liste">
              <button type="button" aria-pressed={statut === "PERDUE"} onClick={() => changer({ statut: "" })}>Perdues<span>{nombre(perdues)}</span></button>
              <button type="button" aria-pressed={statut === "SANS_SYNTHESE"} onClick={() => changer({ statut: "SANS_SYNTHESE" })}>Sans feuille de Synthèse<span>{nombre(sans)}</span></button>
            </div>
          )}
          <TableInterventions filtre={filtre} titre={f.periode ? `${quoi} en ${f.periode}` : quoi} ouvert={fiche} ouvrir={(eps) => changer({ fiche: eps })} />
        </section>
      </div>
      {fiche && <FicheEps eps={fiche} fermer={() => changer({ fiche: "" })} />}
    </>
  );
}

function Chercher({ valeur, changer }: { valeur: string; changer: (v: string) => void }) {
  const [v, setV] = useState(valeur);
  useEffect(() => setV(valeur), [valeur]);
  return (
    <form className="chercher" onSubmit={(e) => { e.preventDefault(); changer(v.trim()); }}>
      <label>EPS dans cette page
        <input type="search" value={v} placeholder="Numéro ou liste collée"
          onChange={(e) => { setV(e.target.value); if (!e.target.value) changer(""); }}
          onPaste={(e) => {
            const colle = e.clipboardData.getData("text");
            if (!/[\r\n\t]/.test(colle)) return;
            e.preventDefault();
            const liste = colle.trim().replace(/\s+/g, " ");
            setV(liste);
            changer(liste);
          }} />
      </label>
    </form>
  );
}

function Regles() {
  return (
    <details className="regles">
      <summary>Comment c’est compté</summary>
      <ul>
        <li><b>Perdue :</b> l’EPS est dans une facture Technow et dans aucune Synthèse, ni un autre mois, ni l’autre type. Un EPS présent dans la Synthèse n’est pas perdu, même s’il y est à 0 €.</li>
        <li><b>Période :</b> celle de Gringotts. Si Gringotts n’a pas l’EPS, celle de Technow, et la liste le dit.</li>
        <li><b>Plusieurs mois Gringotts :</b> l’EPS compte une seule fois, dans le premier mois qui a une feuille de Synthèse. La somme des mois donne le total.</li>
        <li><b>Sans feuille :</b> le mois n’a pas de feuille de Synthèse pour ce type. On ne peut pas dire que c’est perdu, donc c’est à part.</li>
        <li><b>Montant :</b> celui de Technow. Si l’EPS y est plusieurs fois, le plus grand.</li>
        <li><b>Différence avec « Manquants » :</b> l’onglet Croisement compte aussi ce qui manque chez Kyntus ou Gringotts, et demande une feuille pour tous les mois de l’EPS. Les deux nombres ne sont donc pas égaux.</li>
      </ul>
    </details>
  );
}
