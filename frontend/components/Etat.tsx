"use client";
import Link from "next/link";
import type { ReactNode } from "react";

export function Erreur({ erreur, refaire }: { erreur: unknown; refaire?: () => void }) {
  return (
    <div className="message message-erreur" role="alert">
      <p>{erreur instanceof Error ? erreur.message : "Une erreur est arrivée."}</p>
      {refaire && <button type="button" onClick={refaire}>Réessayer</button>}
    </div>
  );
}

export function Vide({ titre, children, action }: { titre: string; children?: ReactNode; action?: [string, string] }) {
  return (
    <div className="vide">
      <h2>{titre}</h2>
      {children && <p>{children}</p>}
      {action && <Link className="bouton" href={action[0]}>{action[1]}</Link>}
    </div>
  );
}
