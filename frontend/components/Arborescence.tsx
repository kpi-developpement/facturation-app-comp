/** Le dossier attendu, tel que l'app le reconnaît. */
export function Arborescence() {
  return (
    <figure className="arbre">
      <figcaption>
        <h2>Le dossier attendu</h2>
        <p>Les quatre dossiers peuvent être dans un ou plusieurs dossiers parents. L’app reconnaît chaque fichier par son dossier, son nom et ses colonnes.</p>
      </figcaption>
      <ul>
        <li className="source-KYNTUS"><b>Facture KYNTUS … RACC</b> un dossier par mois, « 01 - JANVIER 2026 », avec un Excel
          <span>Feuille A : CODE_INTER, TOTAL, DATE_RDV</span></li>
        <li className="source-KYNTUS"><b>Facture KYNTUS … SAV</b> un dossier par année, puis « SAV M10 » ou « M9 »
          <span>Feuille A : CODE_INTER, TOTAL, DATE_RDV</span></li>
        <li className="source-GRINGOTTS"><b>Factures GRINGOTTS</b> un CSV par mois, « RACC 2025-M07.csv »
          <span>idIntervention, TOTAL, periode. Des fichiers « SAV 2025-M07.csv » sont acceptés aussi.</span></li>
        <li className="source-SYNTHESE"><b>Synthèses</b> un Excel par année, une feuille par mois, « RACC_M07 », « SAV_M07 »
          <span>ID_INTER, TOTAL_VALIDE, Remarque</span></li>
      </ul>
    </figure>
  );
}
