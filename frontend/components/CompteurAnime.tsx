"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Anime les compteurs numériques et montants en douceur dans le navigateur,
 * tout en rendant immédiatement la valeur exacte lors des tests (jsdom) ou en mouvement réduit.
 */
export function CompteurAnime({
  valeur,
  formater,
  duree = 520,
}: {
  valeur: number;
  formater: (n: number) => string;
  duree?: number;
}) {
  const instantane =
    typeof window === "undefined" ||
    (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) ||
    (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false);

  const [affiche, setAffiche] = useState(instantane ? valeur : 0);
  const precedent = useRef(instantane ? valeur : 0);

  useEffect(() => {
    if (instantane) {
      precedent.current = valeur;
      setAffiche(valeur);
      return;
    }
    const depart = precedent.current;
    const delta = valeur - depart;
    if (Math.abs(delta) < 0.005) {
      setAffiche(valeur);
      precedent.current = valeur;
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const etape = (t: number) => {
      const p = Math.min(1, (t - t0) / duree);
      const courbe = 1 - Math.pow(1 - p, 4);
      const courant = depart + delta * courbe;
      setAffiche(courant);
      if (p < 1) {
        raf = window.requestAnimationFrame(etape);
      } else {
        precedent.current = valeur;
        setAffiche(valeur);
      }
    };
    raf = window.requestAnimationFrame(etape);
    return () => {
      window.cancelAnimationFrame(raf);
      precedent.current = valeur;
    };
  }, [valeur, duree, instantane]);

  const entier = Number.isInteger(valeur);
  return <>{formater(entier ? Math.round(affiche) : affiche)}</>;
}
