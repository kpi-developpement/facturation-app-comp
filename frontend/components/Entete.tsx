"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ecrireRecherche, lireRecherche } from "@/lib/recherche";

const LIENS = [["/", "Interventions perdues"], ["/croisement", "Croisement"], ["/eps", "EPS"], ["/fichiers", "Fichiers"], ["/injecter", "Injecter un dossier"]] as const;

export function Entete() {
  const chemin = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const q = chemin === "/eps" ? params.get("q") ?? "" : "";
  const [texte, setTexte] = useState(q);
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => setTexte(lireRecherche(q)), [q]);

  // « / » met le curseur dans la recherche, comme sur GitHub.
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      const cible = e.target as HTMLElement;
      if (e.key === "/" && !/^(INPUT|SELECT|TEXTAREA)$/.test(cible.tagName)) { e.preventDefault(); champ.current?.focus(); }
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, []);

  // Un champ d'une ligne peut avaler les retours à la ligne d'une colonne Excel : on les remplace par des espaces.
  function coller(e: React.ClipboardEvent<HTMLInputElement>) {
    const colle = e.clipboardData.getData("text");
    if (!/[\r\n\t]/.test(colle)) return;
    e.preventDefault();
    const { selectionStart: d, selectionEnd: f, value } = e.currentTarget;
    setTexte(value.slice(0, d ?? value.length) + colle.trim().replace(/\s+/g, " ") + value.slice(f ?? value.length));
  }

  function chercher(e: React.FormEvent) {
    e.preventDefault();
    const v = texte.trim();
    if (!v) return router.push("/eps");
    // Un numéro complet ouvre directement sa fiche.
    const seul = v.match(/^(?:EPS[-\s]*)?(\d{8,10})$/i);
    router.push(`/eps?q=${encodeURIComponent(ecrireRecherche(v))}&categorie=TOUS${seul ? `&fiche=EPS-${seul[1].padStart(10, "0")}` : ""}`);
  }

  return (
    <header className="entete">
      <Link href="/" className="marque" aria-label="Croisement des factures, accueil">
        <svg width="30" height="18" viewBox="0 0 30 18" aria-hidden="true" fill="none" strokeWidth="3" strokeLinecap="round">
          <path d="M2 3h26" stroke="var(--kyntus)" /><path d="M2 9h8M20 9h8" stroke="var(--gringotts)" /><path d="M2 15h26" stroke="var(--synthese)" />
        </svg>
      </Link>
      <nav aria-label="Pages">
        {LIENS.map(([href, nom]) => <Link key={href} href={href} aria-current={chemin === href ? "page" : undefined}>{nom}</Link>)}
      </nav>
      <form role="search" onSubmit={chercher} className="recherche">
        <label htmlFor="q" className="cache">Chercher un EPS</label>
        <input ref={champ} id="q" type="search" value={texte} onChange={(e) => setTexte(e.target.value)} onPaste={coller} autoComplete="off"
          placeholder="Numéro EPS, ou une liste collée depuis Excel" />
        <button type="submit">Chercher</button>
      </form>
    </header>
  );
}
