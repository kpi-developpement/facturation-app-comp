import { api, envoyer } from "./api";

export type AEnvoyer = { chemin: string; fichier: File };

/** Dossier choisi avec le bouton : webkitRelativePath porte le chemin. */
export const depuisListe = (l: FileList): AEnvoyer[] => [...l].map((f) => ({ chemin: f.webkitRelativePath || f.name, fichier: f }));

/** Dossier ou ZIP glissé : on parcourt l'arborescence. */
export async function depuisGlisser(items: DataTransferItemList): Promise<AEnvoyer[]> {
  const entrees = [...items].map((i) => i.webkitGetAsEntry()).filter((e): e is FileSystemEntry => e !== null);
  const r: AEnvoyer[] = [];
  const parcourir = async (e: FileSystemEntry): Promise<void> => {
    if (e.isFile) {
      const fichier = await new Promise<File>((ok, ko) => (e as FileSystemFileEntry).file(ok, ko));
      r.push({ chemin: e.fullPath.replace(/^\//, ""), fichier });
      return;
    }
    const lecteur = (e as FileSystemDirectoryEntry).createReader();
    for (;;) { // readEntries rend les fichiers par paquets de 100
      const lot = await new Promise<FileSystemEntry[]>((ok, ko) => lecteur.readEntries(ok, ko));
      if (!lot.length) break;
      for (const x of lot) await parcourir(x);
    }
  };
  for (const e of entrees) await parcourir(e);
  return r;
}

export async function injecter(liste: AEnvoyer[], progres: (part: number) => void): Promise<number> {
  const { id } = await api<{ id: number }>("POST", "/api/injections");
  const total = liste.reduce((n, f) => n + f.fichier.size, 0) || 1;
  let envoye = 0;
  for (const f of liste) {
    await envoyer(id, f.chemin, f.fichier, (o) => progres((envoye + o) / total));
    envoye += f.fichier.size;
    progres(envoye / total);
  }
  await api("POST", `/api/injections/${id}/lecture`);
  return id;
}
