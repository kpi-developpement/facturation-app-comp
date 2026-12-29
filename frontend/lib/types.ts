export type Source = "KYNTUS" | "GRINGOTTS" | "SYNTHESE";
export type TypeInter = "RACC" | "SAV";
export type Categorie = "MANQUANT" | "DOUBLON_PERIODE" | "DOUBLON_FICHIER" | "RACC_ET_SAV" | "DEJA_FACTURE" | "ECART_MONTANT" | "PERIODE_DECALEE";
export type Statut = "PRESENT" | "MANQUANT" | "AUTRE_TYPE" | "SANS_FICHIER";

export type Tableau = {
  nbEps: number;
  nbEpsPropres: number;
  dernier: string | null;
  cases: { source: Source; type: TypeInter; periode: string; lignes: number; total: number }[];
  anomalies: { categorie: "MANQUANT" | "DOUBLON"; source: Source; type: TypeInter; periode: string; nb: number }[];
  bilans: { categorie: Categorie; libelle: string; explication: string; nb: number; nbAvecMontant: number; montant: number }[];
  manquants: { source: Source; type: TypeInter; nb: number; montant: number }[];
};

export type Eps = {
  eps: string; type: TypeInter; periodes: string[];
  kStatut: Statut; kNb: number; kTotal: number | null; kPeriodes: string[];
  gStatut: Statut; gNb: number; gTotal: number | null; gPeriodes: string[]; gVu: number | null;
  sStatut: Statut; sNb: number; sTotal: number | null; sPeriodes: string[];
  anomalies: Categorie[]; valeur: number | null; detail: string | null;
};

export type PageEps = { total: number; nbEps: number; montant: number | null; lignes: Eps[] };

export type Fiche = {
  eps: string;
  croisement: Eps[];
  lignes: {
    source: Source; type: TypeInter; periode: string; chemin: string; feuille: string; num: number; dateRdv: string | null;
    total: number | null; totalFinal: number | null; totalGringotts: number | null; etat: string | null; remarque: string | null;
    donnees: Record<string, string | number | boolean>;
  }[];
  anomalies: { type: TypeInter; categorie: Categorie; source: Source | null; montant: number | null; detail: string }[];
};

export type EcartFrequent = { paire: string; ecart: number; nb: number };

export type Alerte = { niveau: "INFO" | "ATTENTION"; texte: string };
export type StatutInjection = "ENVOI" | "LECTURE" | "A_VALIDER" | "CROISEMENT" | "VALIDEE" | "ERREUR";
export type Fichier = { id: number; chemin: string; taille: number; statut: "RECU" | "LECTURE" | "LU" | "NON_COMPRIS" | "IDENTIQUE" | "ERREUR"; message: string | null };
export type Feuille = {
  id: number; fichierId: number; chemin: string; nom: string; role: "CROISEE" | "ANNEXE" | "NON_COMPRISE";
  source: Source | null; type: TypeInter | null; periode: string | null; periodeLue: string | null; moisRdv: string | null; partRdv: number | null;
  ignoree: boolean; nbLignes: number; nbRejets: number; nbSansMontant: number; total: number;
  colonnesNouvelles: string[]; colonnesAbsentes: string[]; alertes: Alerte[]; remplace: number | null;
};
export type DetailInjection = {
  injection: { id: number; statut: StatutInjection; message: string | null };
  fichiers: Fichier[];
  feuilles: Feuille[];
};

/** Ce que Gringotts sait d'une intervention Technow. */
export type EtatGringotts = "TROUVE" | "ABSENT" | "SANS_FICHIER";
export type FiltreGringotts = EtatGringotts | "NON_TROUVE";
export type StatutIntervention = "PERDUE" | "DANS_SYNTHESE" | "SANS_SYNTHESE" | "TOUT";
export type Mois = {
  periode: string;
  technow: number;
  montantTechnow: number;
  dansSynthese: number;
  montantSynthese: number;
  montantTechnowSynthese: number;
  perdues: number;
  perduesZero: number;
  montantPerdu: number;
  perduesGringotts: number;
  montantPerduGringotts: number;
  perduesNiSyntheseNiGringotts: number;
  montantPerduNiSyntheseNiGringotts: number;
  sansSynthese: number;
  montantSansSynthese: number;
};
export type ParType = {
  type: TypeInter;
  technow: number;
  montantTechnow: number;
  dansSynthese: number;
  montantSynthese: number;
  perdues: number;
  montantPerdu: number;
  perduesGringotts: number;
  perduesIntrouvables: number;
};
export type Comparaison = {
  vide: boolean;
  mois: Mois[];
  perdues: { gringotts: EtatGringotts; nb: number; montant: number }[];
  parType: ParType[];
};
export type Intervention = {
  eps: string;
  types: TypeInter[];
  periode: string;
  origine: "GRINGOTTS" | "TECHNOW";
  statut: "PERDUE" | "DANS_SYNTHESE" | "SANS_SYNTHESE";
  gringotts: EtatGringotts;
  kNb: number;
  kTotal: number | null;
  kPeriodes: string[];
  gTotal: number | null;
  gPeriodes: string[];
  sTotal: number | null;
  sPeriodes: string[];
};
export type PageInterventions = { total: number; montant: number | null; lignes: Intervention[] };
