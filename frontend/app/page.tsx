"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { BoutonExport } from "@/components/BoutonExport";
import { ComparaisonMois } from "@/components/ComparaisonMois";
import { CompteurAnime } from "@/components/CompteurAnime";
import { Erreur, Vide } from "@/components/Etat";
import { FicheEps } from "@/components/FicheEps";
import { TableInterventions, type FiltreInterventions } from "@/components/TableInterventions";
import { api } from "@/lib/api";
import { euros, eurosRonds, nombre, pluriel } from "@/lib/format";
import { ecrireRecherche, lireRecherche } from "@/lib/recherche";
import type { Comparaison, EtatGringotts, Mois, StatutIntervention } from "@/lib/types";
import { useFiltres } from "@/lib/useFiltres";

const CLES = ["q", "type", "statut", "periode", "gringotts", "montant", "tri"] as const;
const GRINGOTTS: [EtatGringotts, string][] = [
  ["TROUVE", "Trouvées chez Gringotts"],
  ["ABSENT", "Absentes de Gringotts (CSV présent)"],
  ["SANS_FICHIER", "Pas de fichier Gringotts (SAV)"],
];

const delai = (ms: number): CSSProperties => ({ "--delai": `${ms}ms` } as CSSProperties);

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
    queryKey: ["comparaison", commun],
    placeholderData: keepPreviousData,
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

  const somme = (k: Exclude<keyof Mois, "periode">) => c.mois.reduce((n, m) => n + (Number(m[k]) || 0), 0);
  const totalTechnow = somme("technow");
  const montantTechnow = somme("montantTechnow");
  const dansSynthese = somme("dansSynthese");
  const montantSynthese = somme("montantSynthese");
  const perdues = somme("perdues");
  const perduesZero = somme("perduesZero");
  const montantPerdu = somme("montantPerdu");
  const sans = somme("sansSynthese");

  // Ventilation Gringotts des dossiers non payés (indépendante du sous-filtre Gringotts actif)
  const parG = (id: EtatGringotts) => c.perdues.find((x) => x.gringotts === id) ?? { nb: 0, montant: 0 };
  const gTrouve = parG("TROUVE");
  const gAbsent = parG("ABSENT");
  const gSansCsv = parG("SANS_FICHIER");
  const nbNiSyntheseNiGringotts = gAbsent.nb + gSansCsv.nb;
  const montantNiSyntheseNiGringotts = (Number(gAbsent.montant) || 0) + (Number(gSansCsv.montant) || 0);
  const totalPerduesRef = gTrouve.nb + nbNiSyntheseNiGringotts || 1;

  const pct = (n: number, base = totalTechnow) => (base > 0 ? Math.min(100, Math.max(0, (n / base) * 100)) : 0);
  const tauxRas = totalTechnow > 0 ? Math.round((dansSynthese / totalTechnow) * 1000) / 10 : 0;

  const actifs = Boolean(f.q || f.type || f.gringotts || f.montant || f.periode || f.statut);

  const quoi =
    statut === "DANS_SYNTHESE"
      ? "RAS — Payées dans la Synthèse"
      : statut === "SANS_SYNTHESE"
        ? "Sans feuille de Synthèse"
        : statut === "TOUT"
          ? "Tous les dossiers Technow"
          : f.gringotts === "TROUVE"
            ? "Perdues — Localisées chez Gringotts"
            : f.gringotts === "NON_TROUVE"
              ? "Perdues — Ni Synthèse, ni Gringotts"
              : "Perdues";

  const carteToutActive = statut === "TOUT" && !f.gringotts;
  const carteRasActive = statut === "DANS_SYNTHESE" && !f.gringotts;
  const carteGringottsActive = statut === "PERDUE" && f.gringotts === "TROUVE";
  const carteIntrouvableActive = statut === "PERDUE" && (f.gringotts === "NON_TROUVE" || f.gringotts === "ABSENT");

  return (
    <>
      <section className="scene-bleue anim-bloc" aria-label="Bilan analytique Technow, Synthèse et Gringotts">
        <div className="scene-entete">
          <div>
            <h1>
              <CompteurAnime valeur={perdues} formater={(n) => pluriel(n, "intervention perdue", "interventions perdues")} />
              {", "}
              <CompteurAnime valeur={montantPerdu} formater={euros} />
            </h1>
            <p className="scene-chapeau">
              Sur <strong>{pluriel(totalTechnow, "intervention")} Technow</strong> ({euros(montantTechnow)} attendus),{" "}
              <strong>{nombre(dansSynthese)} sont dans la Synthèse (RAS · {euros(montantSynthese)} payés)</strong>. Les{" "}
              <strong>{nombre(perdues)}</strong> absentes de Synthèse{perduesZero > 0 && <> (dont {nombre(perduesZero)} à 0 €)</>} se répartissent entre{" "}
              <strong>{nombre(gTrouve.nb)} localisées dans Gringotts</strong> (période identifiée) et{" "}
              <strong>{nombre(nbNiSyntheseNiGringotts)} introuvables ni dans Synthèse ni dans Gringotts</strong>.
              {sans > 0 && (
                <> {pluriel(sans, "autre tombe", "autres tombent")} dans un mois sans feuille de Synthèse.</>
              )}
            </p>
          </div>
          <div className="scene-actions">
            <Link href="/injecter" className="bouton-fantome">Injecter / Mettre à jour</Link>
            <BoutonExport chemin="/api/interventions/export" filtre={{ ...filtre, statut }} />
          </div>
        </div>

        <div className="grille-kpi" role="group" aria-label="Triage analytique des dossiers Technow">
          <button
            type="button"
            id="kpi-technow-total"
            className="carte-kpi anim-bloc"
            style={delai(45)}
            aria-pressed={carteToutActive}
            onClick={() => changer(carteToutActive ? { statut: "", gringotts: "" } : { statut: "TOUT", gringotts: "" })}
          >
            <span className="kpi-entete">
              <span className="kpi-etiquette">1. Attendu Technow</span>
              <span className="kpi-puce puce-bleu">100 % réalisé</span>
            </span>
            <span className="kpi-valeur">
              <CompteurAnime valeur={montantTechnow} formater={eurosRonds} />
            </span>
            <span className="kpi-sous">
              <strong><CompteurAnime valeur={totalTechnow} formater={nombre} /> EPS</strong>
              <span>Base facturable</span>
            </span>
            <span className="kpi-jauge" aria-hidden="true">
              <i className="jauge-bleu" style={{ width: "100%" }} />
            </span>
          </button>

          <button
            type="button"
            id="kpi-ras-synthese"
            className="carte-kpi anim-bloc"
            style={delai(95)}
            aria-pressed={carteRasActive}
            onClick={() => changer(carteRasActive ? { statut: "", gringotts: "" } : { statut: "DANS_SYNTHESE", gringotts: "" })}
          >
            <span className="kpi-entete">
              <span className="kpi-etiquette">2. Dans Synthèse · RAS</span>
              <span className="kpi-puce puce-ras">{tauxRas} % payé</span>
            </span>
            <span className="kpi-valeur">
              <CompteurAnime valeur={montantSynthese} formater={eurosRonds} />
            </span>
            <span className="kpi-sous">
              <strong><CompteurAnime valeur={dansSynthese} formater={nombre} /> EPS</strong>
              <span>Rien à signaler</span>
            </span>
            <span className="kpi-jauge" aria-hidden="true">
              <i className="jauge-ras" style={{ width: `${pct(dansSynthese)}%` }} />
            </span>
          </button>

          <button
            type="button"
            id="kpi-chez-gringotts"
            className="carte-kpi anim-bloc"
            style={delai(145)}
            aria-pressed={carteGringottsActive}
            onClick={() =>
              changer(carteGringottsActive ? { statut: "", gringotts: "" } : { statut: "", gringotts: "TROUVE" })
            }
          >
            <span className="kpi-entete">
              <span className="kpi-etiquette">3. Chez Gringotts</span>
              <span className="kpi-puce puce-gringotts">
                {Math.round((gTrouve.nb / totalPerduesRef) * 100)} % impayés
              </span>
            </span>
            <span className="kpi-valeur">
              <CompteurAnime valeur={Number(gTrouve.montant) || 0} formater={eurosRonds} />
            </span>
            <span className="kpi-sous">
              <strong><CompteurAnime valeur={gTrouve.nb} formater={nombre} /> EPS</strong>
              <span>Période Gringotts connue</span>
            </span>
            <span className="kpi-jauge" aria-hidden="true">
              <i className="jauge-gringotts" style={{ width: `${pct(gTrouve.nb, totalPerduesRef)}%` }} />
            </span>
          </button>

          <button
            type="button"
            id="kpi-introuvables"
            className="carte-kpi anim-bloc"
            style={delai(195)}
            aria-pressed={carteIntrouvableActive}
            onClick={() =>
              changer(carteIntrouvableActive ? { statut: "", gringotts: "" } : { statut: "", gringotts: "NON_TROUVE" })
            }
          >
            <span className="kpi-entete">
              <span className="kpi-etiquette">4. Ni Synthèse · Ni Gringotts</span>
              <span className="kpi-puce puce-alerte">
                {Math.round((nbNiSyntheseNiGringotts / totalPerduesRef) * 100)} % impayés
              </span>
            </span>
            <span className="kpi-valeur">
              <CompteurAnime valeur={montantNiSyntheseNiGringotts} formater={eurosRonds} />
            </span>
            <span className="kpi-sous">
              <strong><CompteurAnime valeur={nbNiSyntheseNiGringotts} formater={nombre} /> EPS</strong>
              <span>{nombre(gAbsent.nb)} absents · {nombre(gSansCsv.nb)} sans CSV</span>
            </span>
            <span className="kpi-jauge" aria-hidden="true">
              <i className="jauge-alerte" style={{ width: `${pct(nbNiSyntheseNiGringotts, totalPerduesRef)}%` }} />
            </span>
          </button>
        </div>

        <div className="bandeau-flux anim-bloc" style={delai(230)}>
          <div className="flux-gauche">
            <div className="flux-legende-titre">
              <span>
                <strong>Flux de croisement :</strong> Technow ➔ Synthèse (RAS) ➔ Gringotts (Période) ➔ Introuvables
              </span>
              <span>Écart restant : <strong>{euros(montantPerdu)}</strong></span>
            </div>
            <div className="barre-globale" aria-hidden="true">
              {dansSynthese > 0 && <span className="seg-ras" style={{ width: `${pct(dansSynthese)}%` }} />}
              {gTrouve.nb > 0 && <span className="seg-gringotts" style={{ width: `${pct(gTrouve.nb)}%` }} />}
              {nbNiSyntheseNiGringotts > 0 && (
                <span className="seg-introuvable" style={{ width: `${pct(nbNiSyntheseNiGringotts)}%` }} />
              )}
              {sans > 0 && <span className="seg-attente" style={{ width: `${pct(sans)}%` }} />}
            </div>
            <ul className="flux-etapes">
              <li><i className="puce-point seg-ras" />RAS Payé ({nombre(dansSynthese)})</li>
              <li><i className="puce-point seg-gringotts" />Absent Synthèse · Trouvé Gringotts ({nombre(gTrouve.nb)})</li>
              <li><i className="puce-point seg-introuvable" />Absent Synthèse &amp; Gringotts ({nombre(nbNiSyntheseNiGringotts)})</li>
              {sans > 0 && <li><i className="puce-point seg-attente" />Mois sans feuille Synthèse ({nombre(sans)})</li>}
            </ul>
          </div>

          {c.parType && c.parType.length > 0 && (
            <div className="flux-types" role="group" aria-label="Analytique par type RACC et SAV">
              {c.parType.map((pt) => {
                const actif = f.type === pt.type;
                const taux = pt.technow > 0 ? Math.round((pt.dansSynthese / pt.technow) * 100) : 0;
                return (
                  <button
                    key={pt.type}
                    type="button"
                    className="carte-type"
                    aria-pressed={actif}
                    onClick={() => changer({ type: actif ? "" : pt.type })}
                  >
                    <span className="carte-type-tete">
                      <strong>{pt.type}</strong>
                      <span>{taux} % RAS</span>
                    </span>
                    <span className="carte-type-detail">
                      <span>{nombre(pt.technow)} EPS</span>
                      <span>{nombre(pt.perdues)} perdues ({eurosRonds(pt.montantPerdu)})</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <div className="barre-filtres anim-bloc" style={delai(260)}>
        <Chercher valeur={f.q ? lireRecherche(f.q) : ""} changer={(v) => changer({ q: ecrireRecherche(v) })} />
        <label>Type
          <select value={f.type} onChange={(e) => changer({ type: e.target.value })}>
            <option value="">RACC et SAV</option>
            <option value="RACC">RACC</option>
            <option value="SAV">SAV</option>
          </select>
        </label>
        <label>Diagnostic Synthèse
          <select value={statut} onChange={(e) => changer({ statut: e.target.value === "PERDUE" ? "" : e.target.value })}>
            <option value="PERDUE">Absentes de Synthèse — À réclamer ({nombre(perdues)})</option>
            <option value="DANS_SYNTHESE">RAS — Trouvées dans Synthèse ({nombre(dansSynthese)})</option>
            <option value="TOUT">Tous les dossiers Technow ({nombre(totalTechnow)})</option>
            {(sans > 0 || statut === "SANS_SYNTHESE") && (
              <option value="SANS_SYNTHESE">Mois sans feuille de Synthèse ({nombre(sans)})</option>
            )}
          </select>
        </label>
        <label>Gringotts
          <select value={f.gringotts} onChange={(e) => changer({ gringotts: e.target.value })}>
            <option value="">Toutes</option>
            <option value="NON_TROUVE">Ni Synthèse ni Gringotts ({nombre(nbNiSyntheseNiGringotts)})</option>
            {GRINGOTTS.map(([id, nom]) => (
              <option key={id} value={id}>
                {nom} ({nombre(c.perdues.find((x) => x.gringotts === id)?.nb ?? 0)})
              </option>
            ))}
          </select>
        </label>
        <label>Montant Technow
          <select value={f.montant} onChange={(e) => changer({ montant: e.target.value })}>
            <option value="">Tous</option>
            <option value="AVEC">Avec un montant</option>
            <option value="ZERO">À 0 € ou sans montant</option>
          </select>
        </label>
        <label>Trier par
          <select value={f.tri || "montant"} onChange={(e) => changer({ tri: e.target.value === "montant" ? "" : e.target.value })}>
            <option value="montant">Montant Technow</option>
            <option value="periode">Période, ancienne d’abord</option>
            <option value="periodeDesc">Période, récente d’abord</option>
            <option value="eps">Numéro EPS</option>
          </select>
        </label>
        {actifs && (
          <button
            type="button"
            className="bouton-effacer"
            onClick={() => changer({ q: "", type: "", statut: "", gringotts: "", montant: "", periode: "" })}
          >
            Enlever les filtres
          </button>
        )}
      </div>

      <div className="perdues">
        <section className="carte-panneau anim-bloc" style={delai(300)} aria-label="Comparaison par mois">
          <div className="panneau-entete">
            <h2>Analytique par période</h2>
            <p>Clique sur un mois pour filtrer les EPS</p>
          </div>
          <ComparaisonMois
            mois={c.mois}
            statut={statut}
            periode={f.periode}
            choisir={(periode, s) => changer({ periode, statut: s === "PERDUE" ? "" : s })}
          />
          <Regles />
        </section>

        <section className="carte-panneau anim-bloc" style={delai(340)} aria-label="Liste des interventions">
          <div className="onglets" role="group" aria-label="Liste">
            <button
              type="button"
              aria-pressed={statut === "PERDUE" && !f.gringotts}
              onClick={() => changer({ statut: "", gringotts: "" })}
            >
              Perdues<span>{nombre(perdues)}</span>
            </button>
            <button
              type="button"
              aria-pressed={statut === "PERDUE" && f.gringotts === "TROUVE"}
              onClick={() => changer({ statut: "", gringotts: f.gringotts === "TROUVE" ? "" : "TROUVE" })}
            >
              Chez Gringotts<span>{nombre(gTrouve.nb)}</span>
            </button>
            <button
              type="button"
              aria-pressed={statut === "PERDUE" && f.gringotts === "NON_TROUVE"}
              onClick={() => changer({ statut: "", gringotts: f.gringotts === "NON_TROUVE" ? "" : "NON_TROUVE" })}
            >
              Ni Synthèse · Ni Gringotts<span>{nombre(nbNiSyntheseNiGringotts)}</span>
            </button>
            <button
              type="button"
              aria-pressed={statut === "DANS_SYNTHESE"}
              onClick={() => changer({ statut: "DANS_SYNTHESE", gringotts: "" })}
            >
              RAS · Synthèse<span>{nombre(dansSynthese)}</span>
            </button>
            {(sans > 0 || statut === "SANS_SYNTHESE") && (
              <button
                type="button"
                aria-pressed={statut === "SANS_SYNTHESE"}
                onClick={() => changer({ statut: "SANS_SYNTHESE", gringotts: "" })}
              >
                Sans feuille de Synthèse<span>{nombre(sans)}</span>
              </button>
            )}
          </div>
          <TableInterventions
            filtre={filtre}
            titre={f.periode ? `${quoi} en ${f.periode}` : quoi}
            ouvert={fiche}
            ouvrir={(eps) => changer({ fiche: eps })}
          />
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
    <form
      className="chercher"
      onSubmit={(e) => {
        e.preventDefault();
        changer(v.trim());
      }}
    >
      <label>EPS dans cette page
        <input
          id="recherche-eps-page"
          type="search"
          value={v}
          placeholder="Numéro ou liste collée"
          onChange={(e) => {
            setV(e.target.value);
            if (!e.target.value) changer("");
          }}
          onPaste={(e) => {
            const colle = e.clipboardData.getData("text");
            if (!/[\r\n\t]/.test(colle)) return;
            e.preventDefault();
            const liste = colle.trim().replace(/\s+/g, " ");
            setV(liste);
            changer(liste);
          }}
        />
      </label>
    </form>
  );
}

function Regles() {
  return (
    <details className="regles">
      <summary>Logique du triage Technow → Synthèse → Gringotts</summary>
      <ul>
        <li>
          <b>1. RAS (Payée dans Synthèse) :</b> l’intervention Technow est retrouvée dans une Synthèse (même à 0 € ou sur un autre mois). Elle est réglée : rien à signaler.
        </li>
        <li>
          <b>2. Absente de Synthèse → Recherche Gringotts :</b> l’EPS est dans Technow (ce qui doit être payé) mais dans aucune Synthèse. L’app le cherche dans Gringotts et retient sa <b>période Gringotts</b>.
        </li>
        <li>
          <b>3. Ni Synthèse, ni Gringotts :</b> si l’EPS n’est pas non plus chez Gringotts, il est signalé comme introuvable des deux côtés (ou « Sans CSV » pour les SAV sans fichier Gringotts) avec sa période Technow.
        </li>
        <li>
          <b>Plusieurs mois Gringotts :</b> l’EPS compte une seule fois, dans le premier mois qui a une feuille de Synthèse, afin que la somme des mois égale toujours le total.
        </li>
        <li>
          <b>Sans feuille de Synthèse :</b> le mois n’a pas encore de feuille de Synthèse injectée pour ce type ; ces dossiers sont isolés à part.
        </li>
      </ul>
    </details>
  );
}
