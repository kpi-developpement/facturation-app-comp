"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";

/** Les filtres vivent dans l'URL : un lien envoyé à un collègue rouvre la même liste. */
export function useFiltres<K extends string>(cles: readonly K[]) {
  const params = useSearchParams();
  const router = useRouter();
  const chemin = usePathname();
  const lu = cles.map((k) => params.get(k) ?? "").join("\u0000");
  const f = useMemo(() => {
    const v = lu.split("\u0000");
    return Object.fromEntries(cles.map((k, i) => [k, v[i]])) as Record<K, string>;
  }, [lu, cles]);

  function changer(c: Partial<Record<K | "fiche", string>>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(c) as [string, string][]) if (v) p.set(k, v); else p.delete(k);
    const q = p.toString();
    router.replace(q ? `${chemin}?${q}` : chemin, { scroll: false });
  }
  return { f, fiche: params.get("fiche"), changer };
}
