-- Recalcule tout le croisement à partir des feuilles actives. Exécuté dans une transaction.
-- :tolerance = écart de montant ignoré, en euros.

-- 1. Une ligne par EPS, type, source et période ------------------------------------------------
create temp table t_periode on commit drop as
select l.eps, f.type, f.source, f.periode,
       count(*)::int as nb,
       max(l.total) as maxi,
       coalesce(sum(l.total), 0) - coalesce(max(l.total), 0) as en_trop,
       max(l.total_gringotts) as vu,
       string_agg(coalesce(replace(l.total::text, '.', ',') || ' €', 'sans montant'), ' + ' order by l.total desc nulls last) as montants
from ligne l
join feuille f on f.id = l.feuille_id
where f.active
group by l.eps, f.type, f.source, f.periode;
--;;
create index on t_periode (eps, type, source);
--;;
analyze t_periode;
--;;

-- 2. Une ligne par EPS, type et source ---------------------------------------------------------
-- total = le plus grand montant vu dans la source : un doublon ne gonfle pas le montant comparé,
-- ce qu'il ajoute est compté à part dans l'anomalie « doublon ».
create temp table t_source on commit drop as
select eps, type, source, sum(nb)::int as nb, max(maxi) as total, max(vu) as vu,
       array_agg(periode order by periode) as periodes,
       coalesce(sum(maxi), 0) - coalesce(max(maxi), 0) as en_trop,
       string_agg(periode || ' : ' || coalesce(replace(maxi::text, '.', ',') || ' €', 'sans montant'), ', ' order by periode) as par_periode
from t_periode
group by eps, type, source;
--;;
create index on t_source (eps, type);
--;;
analyze t_source;
--;;

-- 3. Quelles sources ont un fichier pour quelles périodes --------------------------------------
create temp table t_eps on commit drop as
select eps, type, array_agg(distinct periode order by periode) as periodes
from t_periode
group by eps, type;
--;;
create temp table t_couverture on commit drop as
select c.type, c.periodes, s.source,
       not exists (select 1 from unnest(c.periodes) p
                   where not exists (select 1 from feuille f
                                     where f.active and f.source = s.source and f.type = c.type and f.periode = p)) as complete
from (select distinct type, periodes from t_eps) c
cross join (values ('KYNTUS'), ('GRINGOTTS'), ('SYNTHESE')) s(source);
--;;
analyze t_eps;
--;;
analyze t_couverture;
--;;

-- 4. La grille EPS × source --------------------------------------------------------------------
-- PRESENT      l'EPS est dans la source
-- AUTRE_TYPE   il y est, mais de l'autre côté (RACC au lieu de SAV, ou l'inverse)
-- MANQUANT     il n'y est nulle part, alors que la source a un fichier pour toutes ses périodes
-- SANS_FICHIER il n'y est pas, mais il manque au moins un fichier pour le dire
create temp table t_grille on commit drop as
select e.eps, e.type, e.periodes, s.source,
       case when p.eps is not null then 'PRESENT'
            when x.eps is not null then 'AUTRE_TYPE'
            when c.complete then 'MANQUANT'
            else 'SANS_FICHIER' end as statut,
       coalesce(p.nb, 0) as nb, p.total, p.vu, coalesce(p.periodes, '{}') as src_periodes
from t_eps e
cross join (values ('KYNTUS'), ('GRINGOTTS'), ('SYNTHESE')) s(source)
join t_couverture c on c.type = e.type and c.periodes = e.periodes and c.source = s.source
left join t_source p on p.eps = e.eps and p.type = e.type and p.source = s.source
left join t_source x on x.eps = e.eps and x.type <> e.type and x.source = s.source;
--;;
create temp table t_croise on commit drop as
select eps, type, periodes,
       max(statut) filter (where source = 'KYNTUS') as k_statut,
       max(nb) filter (where source = 'KYNTUS') as k_nb,
       max(total) filter (where source = 'KYNTUS') as k_total,
       max(src_periodes) filter (where source = 'KYNTUS') as k_periodes,
       max(statut) filter (where source = 'GRINGOTTS') as g_statut,
       max(nb) filter (where source = 'GRINGOTTS') as g_nb,
       max(total) filter (where source = 'GRINGOTTS') as g_total,
       max(src_periodes) filter (where source = 'GRINGOTTS') as g_periodes,
       max(vu) filter (where source = 'SYNTHESE') as g_vu,
       max(statut) filter (where source = 'SYNTHESE') as s_statut,
       max(nb) filter (where source = 'SYNTHESE') as s_nb,
       max(total) filter (where source = 'SYNTHESE') as s_total,
       max(src_periodes) filter (where source = 'SYNTHESE') as s_periodes,
       max(total) as montant
from t_grille
group by eps, type, periodes;
--;;
analyze t_croise;
--;;

-- 5. Les anomalies -----------------------------------------------------------------------------
truncate croisement, anomalie;
--;;
insert into anomalie (eps, type, categorie, source, periodes, montant, detail)
select g.eps, g.type, 'MANQUANT', g.source, g.periodes, c.montant,
       'Absent de ' || initcap(g.source) || ', présent dans ' || (
         select string_agg(initcap(s.source) || ' (' || array_to_string(s.periodes, ', ') || ')', ' et ' order by s.source)
         from t_source s where s.eps = g.eps and s.type = g.type)
from t_grille g
join t_croise c on c.eps = g.eps and c.type = g.type
where g.statut = 'MANQUANT';
--;;
insert into anomalie (eps, type, categorie, source, periodes, montant, detail)
select eps, type, 'DOUBLON_PERIODE', source, periodes, en_trop,
       'Dans ' || array_length(periodes, 1) || ' périodes de ' || initcap(source) || ' (' || par_periode || ')'
from t_source
where array_length(periodes, 1) > 1;
--;;
insert into anomalie (eps, type, categorie, source, periodes, montant, detail)
select eps, type, 'DOUBLON_FICHIER', source, array[periode], en_trop,
       nb || ' lignes dans ' || initcap(source) || ' ' || periode || ' (' || montants || ')'
from t_periode
where nb > 1;
--;;
insert into anomalie (eps, type, categorie, source, periodes, montant, detail)
select c.eps, c.type, 'RACC_ET_SAV', null, c.periodes, c.montant,
       'Présent en RACC (' || (select string_agg(initcap(s.source) || ' ' || array_to_string(s.periodes, ', '), ' ; ' order by s.source)
                               from t_source s where s.eps = c.eps and s.type = 'RACC')
       || ') et en SAV (' || (select string_agg(initcap(s.source) || ' ' || array_to_string(s.periodes, ', '), ' ; ' order by s.source)
                              from t_source s where s.eps = c.eps and s.type = 'SAV') || ')'
from t_croise c
where exists (select 1 from t_eps o where o.eps = c.eps and o.type <> c.type);
--;;
insert into anomalie (eps, type, categorie, source, periodes, montant, detail)
select l.eps, f.type, 'DEJA_FACTURE', f.source, array_agg(distinct f.periode order by f.periode), max(l.total),
       string_agg(distinct l.remarque, ' ; ')
from ligne l
join feuille f on f.id = l.feuille_id
where f.active and l.remarque ~* 'd[eé]j[aà]'
group by l.eps, f.type, f.source;
--;;
insert into anomalie (eps, type, categorie, source, periodes, montant, detail)
select eps, type, 'ECART_MONTANT', null, periodes, haut - bas,
       replace(concat_ws(' ; ', 'Kyntus ' || k_total || ' €', 'Gringotts ' || g_total || ' €',
                 case when g_total is null then 'Gringotts (recopié dans la Synthèse) ' || g_vu || ' €' end, 'Synthèse ' || s_total || ' €'), '.', ',')
from (select c.*, greatest(k_total, coalesce(g_total, g_vu), s_total) as haut, least(k_total, coalesce(g_total, g_vu), s_total) as bas
      from t_croise c) x
where haut - bas > :tolerance;
--;;
insert into anomalie (eps, type, categorie, source, periodes, montant, detail)
select eps, type, 'PERIODE_DECALEE', null, periodes, montant,
       concat_ws(', ', 'Kyntus ' || nullif(array_to_string(k_periodes, ' et '), ''),
                 'Gringotts ' || nullif(array_to_string(g_periodes, ' et '), ''),
                 'Synthèse ' || nullif(array_to_string(s_periodes, ' et '), ''))
from t_croise
where (k_nb > 0 and g_nb > 0 and not k_periodes && g_periodes)
   or (k_nb > 0 and s_nb > 0 and not k_periodes && s_periodes)
   or (g_nb > 0 and s_nb > 0 and not g_periodes && s_periodes);
--;;
update anomalie set detail = replace(detail, 'Synthese', 'Synthèse') where detail like '%Synthese%' and categorie <> 'DEJA_FACTURE';
--;;

-- 6. La table consultée par l'interface --------------------------------------------------------
insert into croisement (eps, type, periodes, k_statut, k_nb, k_total, k_periodes, g_statut, g_nb, g_total, g_periodes, g_vu,
                        s_statut, s_nb, s_total, s_periodes, montant, anomalies, enjeu)
select c.eps, c.type, c.periodes, k_statut, k_nb, k_total, k_periodes, g_statut, g_nb, g_total, g_periodes, g_vu,
       s_statut, s_nb, s_total, s_periodes, c.montant, coalesce(a.categories, '{}'), a.enjeu
from t_croise c
left join (select eps, type, array_agg(distinct categorie order by categorie) as categories, max(montant) as enjeu
           from anomalie group by eps, type) a on a.eps = c.eps and a.type = c.type;
--;;
analyze croisement;
--;;
analyze anomalie;
--;;

-- 7. La page « Interventions perdues » (définie dans V2__interventions_perdues.sql) -------------
refresh materialized view intervention;
--;;
analyze intervention;
