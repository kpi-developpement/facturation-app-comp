-- Une injection = un dossier (ou un ZIP) envoyé par l'utilisateur.
create table injection (
  id         bigserial primary key,
  statut     text not null,            -- ENVOI, LECTURE, A_VALIDER, CROISEMENT, VALIDEE, ERREUR
  message    text,
  cree_le    timestamptz not null default now(),
  valide_le  timestamptz
);

create table fichier (
  id            bigserial primary key,
  injection_id  bigint not null references injection on delete cascade,
  chemin        text not null,         -- chemin dans le dossier injecté
  taille        bigint not null default 0,
  sha256        text,
  statut        text not null,         -- RECU, LECTURE, LU, NON_COMPRIS, IDENTIQUE, ERREUR
  message       text
);
create index on fichier (injection_id);

-- Une feuille Excel (ou un CSV entier). C'est l'unité qu'on croise :
-- une source + un type + une période.
create table feuille (
  id                 bigserial primary key,
  fichier_id         bigint not null references fichier on delete cascade,
  nom                text not null,
  role               text not null,    -- CROISEE, ANNEXE, NON_COMPRISE
  source             text,             -- KYNTUS, GRINGOTTS, SYNTHESE
  type               text,             -- RACC, SAV
  periode            text,             -- 2025-M07
  periode_lue        text,             -- période d'origine, avant correction à la main
  mois_rdv           text,             -- mois le plus fréquent dans DATE_RDV
  part_rdv           int,              -- et son poids en %
  active             boolean not null default false,
  ignoree            boolean not null default false,
  nb_lignes          int not null default 0,
  nb_rejets          int not null default 0,
  nb_sans_montant    int not null default 0,
  total              numeric(14,2) not null default 0,
  colonnes           jsonb not null default '[]',
  colonnes_nouvelles jsonb not null default '[]',
  colonnes_absentes  jsonb not null default '[]',
  alertes            jsonb not null default '[]'
);
create index on feuille (fichier_id);
create index on feuille (source, type, periode) where active;

create table ligne (
  feuille_id       bigint not null references feuille on delete cascade,
  num              int not null,       -- numéro de ligne dans Excel
  eps              text not null,
  date_rdv         date,
  total            numeric(12,2),
  total_final      numeric(12,2),
  total_gringotts  numeric(12,2),
  etat             text,
  remarque         text,
  donnees          json not null       -- la ligne complète ; json et pas jsonb, pour garder l'ordre des colonnes
);
create index on ligne (feuille_id);
create index on ligne (eps);

-- Lignes qui ont un contenu mais pas un EPS lisible.
create table rejet (
  feuille_id  bigint not null references feuille on delete cascade,
  num         int not null,
  valeur      text,
  raison      text not null
);
create index on rejet (feuille_id);

-- Résultat du croisement, recalculé à chaque injection : une ligne par EPS et par type.
create table croisement (
  eps         text not null,
  type        text not null,
  periodes    text[] not null,
  k_statut    text not null,           -- PRESENT, MANQUANT, AUTRE_TYPE, SANS_FICHIER
  k_nb        int not null,
  k_total     numeric(12,2),
  k_periodes  text[] not null,
  g_statut    text not null,
  g_nb        int not null,
  g_total     numeric(12,2),
  g_periodes  text[] not null,
  g_vu        numeric(12,2),           -- montant Gringotts recopié dans la Synthèse
  s_statut    text not null,
  s_nb        int not null,
  s_total     numeric(12,2),
  s_periodes  text[] not null,
  montant     numeric(12,2),           -- le plus grand des trois
  anomalies   text[] not null,
  enjeu       numeric(12,2),           -- le plus grand montant parmi ses anomalies
  primary key (eps, type)
);

create table anomalie (
  id         bigserial primary key,
  eps        text not null,
  type       text not null,
  categorie  text not null,
  source     text,                     -- la source où ça manque, ou où c'est en double
  periodes   text[] not null,
  montant    numeric(12,2),
  detail     text not null
);
create index on anomalie (categorie, source);
create index on anomalie (eps, type);
