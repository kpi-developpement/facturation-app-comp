import { base } from "@/lib/api";

/** Un formulaire et pas un lien : une recherche de milliers d'EPS ne tient pas dans une URL. */
export function BoutonExport({ chemin, filtre }: { chemin: string; filtre: Partial<Record<string, string>> }) {
  return (
    <form method="post" action={base() + chemin}>
      {Object.entries(filtre).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button type="submit" className="bouton">Exporter en Excel</button>
    </form>
  );
}
