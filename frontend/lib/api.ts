/** Le backend est sur la même machine que la page, port 2538, sauf si NEXT_PUBLIC_API_URL dit autre chose. */
export function base(): string {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (typeof window === "undefined") return "http://localhost:2538";
  return `${window.location.protocol}//${window.location.hostname}:2538`;
}

export class ErreurApi extends Error {}

const INJOIGNABLE = "Le backend ne répond pas. Vérifie qu'il tourne sur le port 2538.";

export async function api<T>(methode: string, chemin: string, corps?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(base() + chemin, {
      method: methode,
      headers: corps === undefined ? undefined : { "Content-Type": "application/json" },
      body: corps === undefined ? undefined : JSON.stringify(corps),
    });
  } catch {
    throw new ErreurApi(INJOIGNABLE);
  }
  const texte = await r.text();
  const json = texte ? JSON.parse(texte) : undefined;
  if (!r.ok) throw new ErreurApi(json?.message ?? `Le backend a répondu ${r.status}.`);
  return json as T;
}

/** XMLHttpRequest et pas fetch : lui seul donne la progression de l'envoi. */
export function envoyer(injection: number, chemin: string, fichier: Blob, progres: (octets: number) => void): Promise<void> {
  return new Promise((ok, ko) => {
    const x = new XMLHttpRequest();
    x.open("PUT", `${base()}/api/injections/${injection}/fichiers?chemin=${encodeURIComponent(chemin)}`);
    x.setRequestHeader("Content-Type", "application/octet-stream");
    x.upload.onprogress = (e) => progres(e.loaded);
    x.onload = () => {
      if (x.status < 300) return ok();
      let m = `L'envoi de « ${chemin} » a échoué (${x.status}).`;
      try { m = JSON.parse(x.responseText).message ?? m; } catch { /* réponse sans JSON */ }
      ko(new ErreurApi(m));
    };
    x.onerror = () => ko(new ErreurApi(INJOIGNABLE));
    x.send(fichier);
  });
}
