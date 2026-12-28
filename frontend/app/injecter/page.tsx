"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Arborescence } from "@/components/Arborescence";
import { Erreur } from "@/components/Etat";
import { Recap } from "@/components/Recap";
import { api } from "@/lib/api";
import { depuisGlisser, depuisListe, injecter, type AEnvoyer } from "@/lib/depot";
import { pluriel } from "@/lib/format";
import type { DetailInjection } from "@/lib/types";

export default function Injecter() {
  const qc = useQueryClient();
  const router = useRouter();
  const [suivie, setSuivie] = useState<number | null>(null);
  const [part, setPart] = useState<number | null>(null);
  const [survol, setSurvol] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);
  const zip = useRef<HTMLInputElement>(null);
  const dossier = useRef<HTMLInputElement>(null);
  useEffect(() => { dossier.current?.setAttribute("webkitdirectory", ""); }, []);

  // Une injection laissée en attente se retrouve après un rechargement.
  const courante = useQuery({ queryKey: ["courante"], queryFn: () => api<{ id?: number }>("GET", "/api/injections/courante"), staleTime: 0 });
  const id = suivie ?? courante.data?.id ?? null;
  const detail = useQuery({
    queryKey: ["injection", id], enabled: id !== null && part === null, staleTime: 0,
    queryFn: () => api<DetailInjection>("GET", `/api/injections/${id}`),
    refetchInterval: (q) => (["LECTURE", "CROISEMENT"].includes(q.state.data?.injection.statut ?? "") ? 800 : false),
  });
  const statut = detail.data?.injection.statut;

  useEffect(() => {
    if (statut !== "VALIDEE" || suivie === null) return;
    void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "injection" });
    router.push("/");
  }, [statut, suivie, qc, router]);

  async function envoyer(liste: AEnvoyer[]) {
    if (!liste.length) return;
    setErreur(null);
    setPart(0);
    try {
      setSuivie(await injecter(liste, setPart));
    } catch (e) {
      setErreur(e);
    } finally {
      setPart(null);
    }
  }
  const annuler = useMutation({
    mutationFn: () => api("DELETE", `/api/injections/${id}`),
    onSuccess: () => { setSuivie(null); qc.setQueryData(["courante"], {}); qc.removeQueries({ queryKey: ["injection"] }); },
  });

  if (part !== null) return <Avancement titre="Envoi du dossier" part={part} texte={`${Math.round(part * 100)} %`} />;

  if (detail.data && statut === "LECTURE") {
    const lus = detail.data.fichiers.filter((f) => !["RECU", "LECTURE"].includes(f.statut)).length;
    const n = detail.data.fichiers.length;
    const enCours = detail.data.fichiers.filter((f) => f.statut === "LECTURE").map((f) => f.chemin.split("/").at(-1));
    return <Avancement titre="Lecture des fichiers" part={n ? lus / n : 0} texte={`${lus} sur ${pluriel(n, "fichier")}`} detail={enCours.join(", ")} />;
  }
  if (detail.data && statut === "CROISEMENT") return <Avancement titre="Croisement par EPS" texte="Les anomalies sont en train d’être calculées." />;
  if (detail.data && statut === "A_VALIDER") return <Recap d={detail.data} annuler={() => annuler.mutate()} />;

  return (
    <>
      <h1>Injecter un dossier</h1>
      {erreur != null && <Erreur erreur={erreur} />}
      {statut === "ERREUR" && <Erreur erreur={new Error(detail.data?.injection.message ?? "La dernière injection s’est arrêtée.")} />}
      <div className="deux">
        <div className={`depot ${survol ? "survol" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setSurvol(false); }}
          onDrop={(e) => {
            e.preventDefault();
            setSurvol(false);
            depuisGlisser(e.dataTransfer.items).then(envoyer, setErreur);
          }}>
          <p className="depot-titre">Glisse ici le dossier du projet ou son ZIP</p>
          <p>Rien n’est ajouté à la base avant que tu valides le récapitulatif.</p>
          <div className="actions">
            <button type="button" className="bouton" onClick={() => dossier.current?.click()}>Choisir un dossier</button>
            <button type="button" onClick={() => zip.current?.click()}>Choisir un ZIP ou des fichiers</button>
          </div>
          <input ref={dossier} type="file" multiple hidden aria-label="Dossier" onChange={(e) => { if (e.target.files) void envoyer(depuisListe(e.target.files)); e.target.value = ""; }} />
          <input ref={zip} type="file" multiple accept=".zip,.xlsx,.xlsm,.csv" hidden aria-label="ZIP ou fichiers" onChange={(e) => { if (e.target.files) void envoyer(depuisListe(e.target.files)); e.target.value = ""; }} />
        </div>
        <Arborescence />
      </div>
    </>
  );
}

function Avancement({ titre, part, texte, detail }: { titre: string; part?: number; texte: string; detail?: string }) {
  return (
    <div className="avancement" role="status">
      <h1>{titre}</h1>
      <progress max={1} value={part} aria-label={titre} />
      <p>{texte}</p>
      {detail && <p className="discret">{detail}</p>}
    </div>
  );
}
