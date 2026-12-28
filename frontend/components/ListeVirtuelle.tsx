"use client";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef, type ReactNode } from "react";
import { Erreur, Vide } from "./Etat";

const PAGE = 100;
const HAUTEUR = 48;
type PageDe<T> = { total: number; lignes: T[] };

/** Une longue liste : 100 lignes à la fois depuis le backend, et seules les lignes visibles dans la page. */
export function ListeVirtuelle<T, P extends PageDe<T>>({ nom, filtre, charger, cle, resume, entetes, cellules, classe = "", ouverte, ouvrir }: {
  nom: string;
  filtre: unknown;
  charger: (page: number) => Promise<P>;
  cle: (l: T) => string;
  resume: (premiere: P) => ReactNode;
  entetes: ReactNode;
  cellules: (l: T) => ReactNode;
  classe?: string;
  ouverte: (l: T) => boolean;
  ouvrir: (l: T) => void;
}) {
  const cadre = useRef<HTMLDivElement>(null);
  const r = useInfiniteQuery({
    queryKey: ["liste", nom, filtre],
    queryFn: ({ pageParam }) => charger(pageParam),
    initialPageParam: 0,
    getNextPageParam: (derniere: P, pages: P[]) => (derniere.lignes.length === PAGE ? pages.length : undefined),
  });
  const lignes = r.data?.pages.flatMap((p) => p.lignes) ?? [];

  const v = useVirtualizer({ count: lignes.length, getScrollElement: () => cadre.current, estimateSize: () => HAUTEUR, overscan: 12 });
  const visibles = v.getVirtualItems();
  const fin = visibles.at(-1)?.index ?? 0;
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = r;
  useEffect(() => {
    if (fin > lignes.length - 40 && hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [fin, lignes.length, hasNextPage, isFetchingNextPage, fetchNextPage]);
  const cleFiltre = JSON.stringify(filtre);
  useEffect(() => { cadre.current?.scrollTo({ top: 0 }); }, [cleFiltre]);

  if (r.error) return <Erreur erreur={r.error} refaire={() => r.refetch()} />;
  if (r.isPending) return <div className="attente" role="status">Chargement des EPS…</div>;
  const premiere = r.data.pages[0];
  if (!premiere.total) return <Vide titre="Aucun EPS avec ces filtres">Enlève un filtre, ou vérifie le numéro cherché.</Vide>;

  return (
    <>
      <p className="compte" role="status">{resume(premiere)}</p>
      <div className={`grille ${classe}`} ref={cadre} role="table" aria-rowcount={premiere.total + 1} tabIndex={0} aria-label={nom}>
        <div role="row" className="rang tete">{entetes}</div>
        <div role="rowgroup" style={{ height: v.getTotalSize(), position: "relative" }}>
          {visibles.map((i) => {
            const l = lignes[i.index];
            return (
              <div key={cle(l)} role="row" aria-rowindex={i.index + 2} className={`rang ${ouverte(l) ? "ouvert" : ""}`}
                style={{ position: "absolute", top: 0, left: 0, right: 0, height: i.size, transform: `translateY(${i.start}px)` }}
                onClick={() => ouvrir(l)}>{cellules(l)}</div>
            );
          })}
        </div>
        {isFetchingNextPage && <div className="suite" role="status">Suite…</div>}
      </div>
    </>
  );
}
