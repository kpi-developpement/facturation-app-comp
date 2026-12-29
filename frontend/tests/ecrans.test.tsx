/**
 * Les écrans contre un vrai backend, de l'envoi du ZIP à l'export. Vide la base : à lancer sur une base de test.
 *   python3 ../tests/generer.py /tmp/jeu
 *   API_TEST=/tmp/jeu npx vitest run tests/ecrans.test.tsx
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { Providers } from "@/app/providers";
import Perdues from "@/app/page";
import Croisement from "@/app/croisement/page";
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

  test("base vide : les deux premières pages proposent d'injecter", async () => {
    ouvrir("/", Perdues);
    await screen.findByText("Aucune facture Technow injectée pour l’instant");
    cleanup();
    ouvrir("/croisement", Croisement);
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

  type Attendue = [string, string, string, string, number | null, string[]];
  const interventions = () => Object.entries(attendu.interventions as Record<string, Attendue>);

  test("interventions perdues : le titre, les mois et la liste donnent les nombres plantés", async () => {
    const perdues = interventions().filter(([, i]) => i[0] === "PERDUE");
    const c = ouvrir("/", Perdues);
    const titre = await screen.findByRole("heading", { level: 1 });
    expect(titre.textContent).toContain(`${nombre(perdues.length)} interventions perdues`);
    await screen.findAllByRole("button", { name: /^EPS-/ });
    expect(document.querySelector(".compte")!.textContent).toContain(`Perdues : ${nombre(perdues.length)} interventions`);
    garder("perdues", c);

    const mars = perdues.filter(([, i]) => i[1] === "2026-M03").length;
    const ligne = screen.getByRole("button", { name: "2026-M03" }).closest("tr")!;
    expect(ligne.querySelector(".perdu")!.textContent).toBe(String(mars));
    fireEvent.click(ligne);
    expect(nav.va.at(-1)).toBe("/?periode=2026-M03");
    cleanup();
    ouvrir("/?periode=2026-M03", Perdues);
    await attendre(() => expect(document.querySelector(".compte")!.textContent).toContain(`Perdues en 2026-M03 : ${mars} interventions`));
  });

  test("un EPS sans période Gringotts montre celle de Technow, et dit pourquoi", async () => {
    const cas = Object.entries(attendu.cas as Record<string, string[]>);
    const eps = (nom: string) => cas.find(([, c]) => c[0] === nom)![0];
    for (const [nom, textes] of [
      ["absent de Gringotts", ["2026-M07", "selon Technow", "Absent de Gringotts"]],
      ["SAV sans fichier Gringotts", ["2026-M02", "selon Technow", "Pas de fichier"]],
      ["Gringotts dans un autre mois", ["2026-M04", "selon Gringotts"]],
      ["Gringotts dans deux mois", ["2026-M02", "selon Gringotts", "2026-M02, 2026-M05"]],
    ] as [string, string[]][]) {
      ouvrir(`/?q=${eps(nom)}`, Perdues);
      const ligne = (await screen.findByRole("button", { name: eps(nom) })).closest("[role=row]")!;
      for (const t of textes) expect(ligne.textContent).toContain(t);
      cleanup();
    }
  });

  test("les mois sans feuille de Synthèse ont leur propre liste", async () => {
    const n = interventions().filter(([, i]) => i[0] === "SANS_SYNTHESE").length;
    const c = ouvrir("/?statut=SANS_SYNTHESE", Perdues);
    await attendre(() => expect(document.querySelector(".compte")!.textContent).toContain(`Sans feuille de Synthèse : ${nombre(n)} interventions`));
    garder("sans-synthese", c);
  });

  test("le triage analytique distingue RAS (Synthèse), Gringotts et Ni Synthèse ni Gringotts", async () => {
    const ras = interventions().filter(([, i]) => i[0] === "DANS_SYNTHESE").length;
    const introuvables = interventions().filter(([, i]) => i[0] === "PERDUE" && i[3] !== "TROUVE").length;

    ouvrir("/?statut=DANS_SYNTHESE", Perdues);
    await attendre(() => expect(document.querySelector(".compte")!.textContent).toContain(`RAS — Payées dans la Synthèse : ${nombre(ras)} interventions`));
    expect(screen.getAllByText("RAS · Synthèse").length).toBeGreaterThan(0);
    cleanup();

    ouvrir("/?gringotts=NON_TROUVE", Perdues);
    await attendre(() =>
      expect(document.querySelector(".compte")!.textContent).toContain(`Perdues — Ni Synthèse, ni Gringotts : ${nombre(introuvables)} interventions`),
    );
  });

  test("le croisement montre les anomalies plantées", async () => {
    const c = ouvrir("/croisement", Croisement);
    const ligne = (await screen.findByRole("link", { name: "Manquants" })).closest("tr")!;
    expect(ligne.textContent).toContain(nombre(new Set(attendu.anomalies.MANQUANT.map((a: string[]) => a[0])).size));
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
