/**
 * Les écrans contre un vrai backend, de l'envoi du ZIP à l'export. Vide la base : à lancer sur une base de test.
 *   python3 ../tests/generer.py /tmp/jeu
 *   API_TEST=/tmp/jeu npx vitest run tests/ecrans.test.tsx
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { Providers } from "@/app/providers";
import Croisement from "@/app/page";
import ListeEps from "@/app/eps/page";
import Fichiers from "@/app/fichiers/page";
import Injecter from "@/app/injecter/page";
import { Entete } from "@/components/Entete";
import { api } from "@/lib/api";
import { nombre } from "@/lib/format";
import type { PageEps, Tableau } from "@/lib/types";

const JEU = process.env.API_TEST;
const nav = vi.hoisted(() => ({ chemin: "/", params: new URLSearchParams(), va: [] as string[] }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.chemin, useSearchParams: () => nav.params,
  useRouter: () => ({ push: (u: string) => nav.va.push(u), replace: (u: string) => nav.va.push(u) }),
}));

function ouvrir(chemin: string, El: React.ComponentType) {
  const u = new URL(chemin, "http://x");
  nav.chemin = u.pathname; nav.params = u.searchParams; nav.va = [];
  return render(<Providers><Entete /><main><El /></main></Providers>).container;
}
/** RENDU=dossier garde le HTML de chaque écran, pour le regarder. */
function garder(nom: string, c: HTMLElement) {
  if (!process.env.RENDU) return;
  mkdirSync(process.env.RENDU, { recursive: true });
  writeFileSync(`${process.env.RENDU}/${nom}.html`, c.innerHTML);
}
const attendre = (f: () => void) => waitFor(f, { timeout: 30_000, interval: 100 });

describe.skipIf(!JEU)("écrans", { timeout: 60_000 }, () => {
  const attendu = JEU ? JSON.parse(readFileSync(`${JEU}/attendu.json`, "utf8")) : null;
  beforeAll(async () => {
    Object.defineProperty(Element.prototype, "clientHeight", { get: () => 900 });
    Object.defineProperty(Element.prototype, "clientWidth", { get: () => 1400 });
    Element.prototype.scrollTo = () => {};
    await api("DELETE", "/api/donnees");
  });
  afterEach(cleanup);

  test("base vide : l'accueil propose d'injecter", async () => {
    ouvrir("/", Croisement);
    await screen.findByText("Aucune facture injectée pour l’instant");
  });

  test("envoi du ZIP, correction de juin, validation", async () => {
    const c = ouvrir("/injecter", Injecter);
    const zip = new File([readFileSync(`${JEU}/donnees.zip`)], "donnees.zip");
    fireEvent.change(screen.getByLabelText("ZIP ou fichiers"), { target: { files: [zip] } });
    const juin = await screen.findByRole("button", { name: "Utiliser 2026-M06" }, { timeout: 30_000 });
    garder("recap", c);
    fireEvent.click(juin);
    await attendre(() => expect(screen.queryByRole("button", { name: "Utiliser 2026-M06" })).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Valider et croiser" }));
    await attendre(() => expect(nav.va).toContain("/"));
  });

  test("l'accueil montre les anomalies plantées", async () => {
    const c = ouvrir("/", Croisement);
    const ligne = (await screen.findByRole("link", { name: "Manquants" })).closest("tr")!;
    expect(ligne.textContent).toContain(nombre(attendu.anomalies.MANQUANT.length));
    await screen.findByText("Écarts qui reviennent");
    garder("accueil", c);
  });

  test("chaque chiffre de la planche ouvre une liste du même nombre d'EPS", async () => {
    const t = await api<Tableau>("GET", "/api/tableau");
    for (const a of t.anomalies.filter((_, i) => i % 5 === 0)) {
      const p = await api<PageEps>("POST", "/api/eps", { categorie: a.categorie, source: a.source, type: a.type, periode: a.periode });
      expect([a, p.nbEps]).toEqual([a, a.nb]);
    }
  });

  test("liste, filtre et ouverture d'une fiche", async () => {
    const c = ouvrir("/eps?categorie=MANQUANT&source=GRINGOTTS", ListeEps);
    const eps = await screen.findAllByRole("button", { name: /^EPS-/ });
    expect(screen.getAllByText("Manque").length).toBeGreaterThan(5);
    garder("eps", c);
    fireEvent.click(eps[0]);
    expect(nav.va.at(-1)).toContain(`fiche=${eps[0].textContent}`);
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "SAV" } });
    expect(nav.va.at(-1)).toContain("type=SAV");
  });

  test("la fiche montre les lignes de chaque fichier", async () => {
    const [eps] = attendu.anomalies.DOUBLON_PERIODE[0];
    ouvrir(`/eps?categorie=TOUS&q=${eps}&fiche=${eps}`, ListeEps);
    const f = await screen.findByRole("dialog");
    await within(f).findByText("Lignes dans les fichiers");
    await screen.findByRole("button", { name: eps });
    garder("fiche", document.body);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(nav.va.at(-1)).not.toContain("fiche=");
  });

  test("une longue liste collée est cherchée en entier", async () => {
    const liste: string[] = attendu.anomalies.MANQUANT.map((a: string[]) => a[0]);
    ouvrir("/", Croisement);
    fireEvent.paste(screen.getByRole("searchbox"), { clipboardData: { getData: () => liste.join("\r\n") } });
    fireEvent.submit(screen.getByRole("search"));
    const url = nav.va.at(-1)!;
    expect(url.length).toBeLessThan(200);
    cleanup();
    ouvrir(url, ListeEps);
    await screen.findByText(`Recherche : ${nombre(liste.length)} numéros collés`);
    await attendre(() => expect(document.querySelector(".compte")?.textContent).toContain(nombre(new Set(liste).size)));
  });

  test("fichiers : les rejets se lisent, retirer demande deux clics", async () => {
    const c = ouvrir("/fichiers", Fichiers);
    const rejets = await screen.findAllByRole("button", { name: "2" });
    garder("fichiers", c);
    fireEvent.click(rejets[0]);
    await screen.findByText(/A VERIFIER/);
    fireEvent.click(screen.getAllByRole("button", { name: "Retirer" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: "Oui, retirer" }));
    const n = Object.keys(attendu.totaux).length;
    await screen.findByRole("heading", { name: new RegExp(`^${n - 1} feuilles`) }, { timeout: 30_000 });
  });
});
