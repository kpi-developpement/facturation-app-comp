import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { Entete } from "@/components/Entete";
import { FondInteractif } from "@/components/FondInteractif";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Croisement Technow × Synthèse × Gringotts — Facturation EPS",
  description: "Triage analytique des interventions EPS : RAS dans Synthèse, localisation et période Gringotts, ou dossiers absents partout.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <FondInteractif />
        <div className="coque-app">
          <Providers>
            <Suspense><Entete /></Suspense>
            <main><Suspense>{children}</Suspense></main>
          </Providers>
        </div>
      </body>
    </html>
  );
}
