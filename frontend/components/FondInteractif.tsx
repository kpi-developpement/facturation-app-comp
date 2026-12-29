"use client";
import { useEffect, useRef } from "react";

type Onde = { x: number; y: number; t: number };

/**
 * Fond interactif 60 % Bleu / 40 % Blanc :
 * rubans fluides saphir-cobalt-azur (60 %) s'ouvrant sur une nappe porcelaine blanche (40 %),
 * réactifs au mouvement du curseur, au défilement et aux clics.
 */
export function FondInteractif() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || typeof window === "undefined") return;
    if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) return;

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d", { alpha: false });
    } catch {
      return;
    }
    if (!ctx) return;

    const reduit = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    let w = 0;
    let h = 0;
    let raf = 0;

    // Position lissée du curseur (en coordonnées normalisées 0..1)
    let cibleX = 0.62;
    let cibleY = 0.34;
    let curX = 0.62;
    let curY = 0.34;
    let scrollY = window.scrollY || 0;
    const ondes: Onde[] = [];

    const redimensionner = () => {
      const echelle = Math.min(window.devicePixelRatio || 1, 1.35) * 0.8;
      w = Math.max(320, Math.floor(window.innerWidth * echelle));
      h = Math.max(240, Math.floor(window.innerHeight * echelle));
      canvas.width = w;
      canvas.height = h;
    };

    const surMouvement = (e: PointerEvent) => {
      if (!window.innerWidth || !window.innerHeight) return;
      cibleX = e.clientX / window.innerWidth;
      cibleY = e.clientY / window.innerHeight;
    };

    const surClic = (e: MouseEvent) => {
      if (!window.innerWidth || !window.innerHeight) return;
      ondes.push({
        x: e.clientX / window.innerWidth,
        y: e.clientY / window.innerHeight,
        t: performance.now(),
      });
      if (ondes.length > 5) ondes.shift();
    };

    const surScroll = () => {
      scrollY = window.scrollY || 0;
    };

    const dessiner = (temps: number) => {
      if (!ctx) return;
      const t = temps * 0.00045;
      curX += (cibleX - curX) * 0.065;
      curY += (cibleY - curY) * 0.065;

      const decalScroll = Math.min(scrollY * 0.00018, 0.14);

      // 1. Base porcelaine blanche lumineuse (la part 40 % blanche pure et cristalline)
      const fondBlanc = ctx.createLinearGradient(0, 0, w, h);
      fondBlanc.addColorStop(0, "#f2f7ff");
      fondBlanc.addColorStop(0.55, "#f8fbff");
      fondBlanc.addColorStop(1, "#ffffff");
      ctx.fillStyle = fondBlanc;
      ctx.fillRect(0, 0, w, h);

      // 2. Nappe principale Bleue (~60 % de l'espace visuel) avec frontière ondulante organique
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);

      const pas = Math.max(24, Math.floor(w / 32));
      // La ligne de partage oscille autour de ~60 % de la hauteur/diagonale et réagit au curseur
      for (let x = w; x >= -pas; x -= pas) {
        const nx = Math.max(0, Math.min(1, x / w));
        const distCurseur = Math.exp(-Math.pow((nx - curX) * 2.6, 2));
        const inflexionCurseur = (curY - 0.5) * 0.09 * distCurseur;
        const diagonale = 0.66 - nx * 0.12 - decalScroll * 0.45;
        const vague1 = Math.sin(nx * 3.8 + t * 1.4 + curX * 1.1) * 0.032;
        const vague2 = Math.cos(nx * 6.4 - t * 1.05) * 0.016;
        const ny = diagonale + vague1 + vague2 + inflexionCurseur;
        ctx.lineTo(x, ny * h);
      }
      ctx.closePath();

      const gradBleu = ctx.createLinearGradient(0, 0, w * 0.92, h * 0.72);
      gradBleu.addColorStop(0, "#072359");
      gradBleu.addColorStop(0.38, "#0c3d96");
      gradBleu.addColorStop(0.74, "#1559cb");
      gradBleu.addColorStop(1, "#2474f2");
      ctx.fillStyle = gradBleu;
      ctx.fill();
      ctx.restore();

      // 3. Deuxième ruban fluide azur/cristal à la jonction Bleu / Blanc pour une transition soyeuse
      ctx.save();
      ctx.beginPath();
      for (let x = 0; x <= w + pas; x += pas) {
        const nx = x / w;
        const dist = Math.exp(-Math.pow((nx - curX) * 2.3, 2));
        const haut =
          (0.58 - nx * 0.11 - decalScroll * 0.4 + Math.sin(nx * 4.2 + t * 1.7) * 0.028 + (curY - 0.48) * 0.075 * dist) *
          h;
        if (x === 0) ctx.moveTo(x, haut);
        else ctx.lineTo(x, haut);
      }
      for (let x = w + pas; x >= 0; x -= pas) {
        const nx = x / w;
        const dist = Math.exp(-Math.pow((nx - curX) * 2.3, 2));
        const bas =
          (0.69 - nx * 0.12 - decalScroll * 0.42 + Math.cos(nx * 3.5 - t * 1.3) * 0.03 + (curY - 0.48) * 0.085 * dist) *
          h;
        ctx.lineTo(x, bas);
      }
      ctx.closePath();
      const ruban = ctx.createLinearGradient(0, h * 0.45, w, h * 0.75);
      ruban.addColorStop(0, "rgba(37, 118, 245, 0.28)");
      ruban.addColorStop(0.5, "rgba(96, 165, 255, 0.22)");
      ruban.addColorStop(1, "rgba(255, 255, 255, 0.55)");
      ctx.fillStyle = ruban;
      ctx.fill();
      ctx.restore();

      // 4. Orbes lumineux profonds (parallaxe douce, sans grille ni maillage)
      const orbe1X = w * (0.2 + Math.sin(t * 0.8) * 0.05 + (curX - 0.5) * 0.04);
      const orbe1Y = h * (0.24 + Math.cos(t * 0.65) * 0.04 + (curY - 0.5) * 0.04);
      const g1 = ctx.createRadialGradient(orbe1X, orbe1Y, 0, orbe1X, orbe1Y, w * 0.34);
      g1.addColorStop(0, "rgba(116, 184, 255, 0.24)");
      g1.addColorStop(1, "rgba(21, 89, 203, 0)");
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      const orbe2X = w * (0.82 + Math.cos(t * 0.7) * 0.04 - (curX - 0.5) * 0.03);
      const orbe2Y = h * (0.8 + Math.sin(t * 0.9) * 0.04 - (curY - 0.5) * 0.03);
      const g2 = ctx.createRadialGradient(orbe2X, orbe2Y, 0, orbe2X, orbe2Y, w * 0.32);
      g2.addColorStop(0, "rgba(26, 104, 232, 0.11)");
      g2.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);

      // 5. Halo interactif du curseur (blanc azuré sur le bleu, bleu céleste sur le blanc)
      const px = curX * w;
      const py = curY * h;
      const surZoneBleue = curY < 0.64 - curX * 0.1;
      const rayonHalo = Math.max(w, h) * 0.24;
      const halo = ctx.createRadialGradient(px, py, 0, px, py, rayonHalo);
      if (surZoneBleue) {
        halo.addColorStop(0, "rgba(225, 241, 255, 0.24)");
        halo.addColorStop(0.45, "rgba(112, 179, 255, 0.11)");
        halo.addColorStop(1, "rgba(21, 89, 203, 0)");
      } else {
        halo.addColorStop(0, "rgba(25, 104, 235, 0.13)");
        halo.addColorStop(0.5, "rgba(77, 148, 255, 0.05)");
        halo.addColorStop(1, "rgba(255, 255, 255, 0)");
      }
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);

      // 6. Ondes lumineuses au clic
      for (let i = ondes.length - 1; i >= 0; i--) {
        const age = (temps - ondes[i].t) / 1100;
        if (age >= 1) {
          ondes.splice(i, 1);
          continue;
        }
        const r = age * Math.max(w, h) * 0.22;
        const alpha = (1 - age) * (1 - age) * 0.26;
        ctx.beginPath();
        ctx.arc(ondes[i].x * w, ondes[i].y * h, r, 0, Math.PI * 2);
        ctx.strokeStyle = surZoneBleue
          ? `rgba(255, 255, 255, ${alpha})`
          : `rgba(21, 89, 203, ${alpha * 0.8})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      if (!reduit && !document.hidden) {
        raf = window.requestAnimationFrame(dessiner);
      }
    };

    const surVisibilite = () => {
      if (!document.hidden && !reduit) {
        window.cancelAnimationFrame(raf);
        raf = window.requestAnimationFrame(dessiner);
      }
    };

    redimensionner();
    dessiner(performance.now());

    window.addEventListener("resize", redimensionner, { passive: true });
    window.addEventListener("pointermove", surMouvement, { passive: true });
    window.addEventListener("click", surClic, { passive: true });
    window.addEventListener("scroll", surScroll, { passive: true });
    document.addEventListener("visibilitychange", surVisibilite);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", redimensionner);
      window.removeEventListener("pointermove", surMouvement);
      window.removeEventListener("click", surClic);
      window.removeEventListener("scroll", surScroll);
      document.removeEventListener("visibilitychange", surVisibilite);
    };
  }, []);

  return (
    <div className="fond-interactif" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  );
}
