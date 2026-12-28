import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { Entete } from "@/components/Entete";
import { Providers } from "./providers";

export const metadata: Metadata = { title: "Croisement des factures", description: "Kyntus, Gringotts et Synthèse croisés par EPS" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <Providers>
          <Suspense><Entete /></Suspense>
          <main><Suspense>{children}</Suspense></main>
        </Providers>
      </body>
    </html>
  );
}
