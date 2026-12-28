"use client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { BoutonExport } from "@/components/BoutonExport";
import { FicheEps } from "@/components/FicheEps";
import { TableEps, type FiltreEps } from "@/components/TableEps";
import { api } from "@/lib/api";
import { etendue, nombre, NOM_SOURCE, SOURCES } from "@/lib/format";
import { lireRecherche, numeros } from "@/lib/recherche";
import type { Tableau } from "@/lib/types";
import { useFiltres } from "@/lib/useFiltres";

const CLES = ["q", "type", "periode", "categorie", "source", "avecMontant", "montantMin", "tri"] as const;

export default function ListeEps() {
  const { f, fiche, changer } = useFiltres(CLES);
  const { data: t } = useQuery({ queryKey: ["tableau"], queryFn: () => api<Tableau>("GET", "/api/tableau") });
  const cat = f.categorie || "ANOMALIE";
  const filtre: FiltreEps = useMemo(() => {
    const r: FiltreEps = {};
    for (const k of CLES) if (f[k]) r[k] = f[k];
    if (f.q) r.q = lireRecherche(f.q);
    if (cat === "TOUS") delete r.categorie; else r.categorie = cat;
    return r;
  }, [f, cat]);

  const onglets: [string, string, number | undefined][] = [
    ["ANOMALIE", "Toutes les anomalies", t && t.nbEps - t.nbEpsPropres],
    ...(cat === "DOUBLON" ? [["DOUBLON", "Tous les doublons", undefined] as [string, string, undefined]] : []),
    ...(t?.bilans ?? []).map((b): [string, string, number] => [b.categorie, b.libelle, b.nb]),
    ["TOUS", "Tous les EPS", t?.nbEps],
  ];
  const avecSource = !["ECART_MONTANT", "PERIODE_DECALEE", "RACC_ET_SAV"].includes(cat);
  const nomSource = cat === "MANQUANT" ? "Manque dans" : cat.startsWith("DOUBLON") ? "En double dans" : "Présent dans";
  const actifs = (["q", "type", "periode", "source", "avecMontant", "montantMin"] as const).some((k) => f[k]);

  return (
    <div className="page-eps">
      <div className="onglets" role="group" aria-label="Anomalie">
        {onglets.map(([id, nom, n]) => (
          <button key={id} type="button" aria-pressed={cat === id}
            onClick={() => changer({ categorie: id, ...(["ECART_MONTANT", "PERIODE_DECALEE", "RACC_ET_SAV"].includes(id) ? { source: "" } : {}) })}>
            {nom}{n !== undefined && <span>{nombre(n)}</span>}
          </button>
        ))}
      </div>
      <div className="filtres">
        <label>Type
          <select value={f.type} onChange={(e) => changer({ type: e.target.value })}><option value="">RACC et SAV</option><option>RACC</option><option>SAV</option></select>
        </label>
        <label>Période
          <select value={f.periode} onChange={(e) => changer({ periode: e.target.value })}>
            <option value="">Toutes</option>{etendue(t?.cases.map((c) => c.periode) ?? []).map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        {avecSource && (
          <label>{nomSource}
            <select value={f.source} onChange={(e) => changer({ source: e.target.value })}>
              <option value="">Toutes les sources</option>{SOURCES.map((s) => <option key={s} value={s}>{NOM_SOURCE[s]}</option>)}
            </select>
          </label>
        )}
        <MontantMin valeur={f.montantMin} changer={(v) => changer({ montantMin: v })} />
        <label>Trier par
          <select value={f.tri || "enjeu"} onChange={(e) => changer({ tri: e.target.value === "enjeu" ? "" : e.target.value })}>
            <option value="enjeu">Montant concerné</option><option value="eps">Numéro EPS</option><option value="periode">Période, ancienne d’abord</option><option value="periodeDesc">Période, récente d’abord</option>
          </select>
        </label>
        <label className="coche"><input type="checkbox" checked={f.avecMontant === "true"} onChange={(e) => changer({ avecMontant: e.target.checked ? "true" : "" })} />Masquer les lignes à 0 €</label>
        {actifs && <button type="button" onClick={() => changer({ q: "", type: "", periode: "", source: "", avecMontant: "", montantMin: "" })}>Enlever les filtres</button>}
        {cat !== "TOUS" && (
          <BoutonExport chemin="/api/export" filtre={Object.fromEntries(Object.entries(filtre).filter(([k]) => k !== "tri"))} />
        )}
      </div>
      {f.q && <p className="cherche">Recherche : {resumer(filtre.q ?? "")}</p>}
      <TableEps filtre={filtre} ouvert={fiche} ouvrir={(eps) => changer({ fiche: eps })} />
      {fiche && <FicheEps key="fiche" eps={fiche} fermer={() => changer({ fiche: "" })} />}
    </div>
  );
}

function resumer(q: string): string {
  const n = numeros(q).length;
  return n > 5 ? `${nombre(n)} numéros collés` : q;
}

function MontantMin({ valeur, changer }: { valeur: string; changer: (v: string) => void }) {
  const [v, setV] = useState(valeur);
  useEffect(() => setV(valeur), [valeur]);
  const valider = () => {
    const n = Number(v.replace(",", "."));
    const propre = v.trim() && Number.isFinite(n) && n > 0 ? String(n) : "";
    setV(propre);
    if (propre !== valeur) changer(propre);
  };
  return (
    <label>Montant d’au moins
      <input className="court" inputMode="decimal" placeholder="0 €" value={v} onChange={(e) => setV(e.target.value)} onBlur={valider}
        onKeyDown={(e) => { if (e.key === "Enter") valider(); }} />
    </label>
  );
}
