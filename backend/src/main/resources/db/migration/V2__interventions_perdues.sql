-- La page « Interventions perdues » : une ligne par EPS fait par Technow (Kyntus RACC et SAV).
--
-- C'est une vue matérialisée : elle se remplit toute seule à la mise à jour, à partir de ce qui est déjà
-- injecté, puis elle est rafraîchie à la fin de chaque croisement.
--
-- statut           DANS_SYNTHESE   l'EPS est dans une Synthèse, quel que soit le mois ou le type
--                  PERDUE          il n'est dans aucune Synthèse, et sa période a pourtant une feuille de Synthèse
--                  SANS_SYNTHESE   il n'est dans aucune Synthèse, mais sa période n'a pas de feuille : on ne peut rien dire
-- gringotts        TROUVE          l'EPS est chez Gringotts
--                  ABSENT          Gringotts a un fichier pour tous les mois Technow de l'EPS, et l'EPS n'y est pas
--                  SANS_FICHIER    il manque au moins un de ces fichiers
-- periode          une seule par EPS, pour que la somme des mois donne le total : celle de Gringotts,
--                  sinon celle de Technow. S'il y en a plusieurs, la première qui a une feuille de Synthèse,
--                  sinon la première. Toutes restent visibles dans g_periodes et k_periodes.
create materialized view intervention as
with eps_technow as (
  select eps,
         array_agg(type order by type) filter (where k_nb > 0) as types,
         sum(k_nb)::int as k_nb,
         max(k_total) as k_total,
         sum(g_nb) > 0 as chez_gringotts,
         max(g_total) as g_total,
         sum(s_nb) > 0 as dans_synthese,
         max(s_total) as s_total
  from croisement
  group by eps
  having sum(k_nb) > 0
),
couverture as (
  select distinct source, type, periode from feuille where active
),
presence as (
  select c.eps, c.type, x.source, p.periode,
         exists (select 1 from couverture v where v.source = 'SYNTHESE' and v.type = c.type and v.periode = p.periode) as a_synthese,
         exists (select 1 from couverture v where v.source = 'GRINGOTTS' and v.type = c.type and v.periode = p.periode) as a_gringotts
  from croisement c
  join eps_technow e on e.eps = c.eps
  cross join lateral (values ('KYNTUS', c.k_periodes), ('GRINGOTTS', c.g_periodes), ('SYNTHESE', c.s_periodes)) x(source, periodes)
  cross join lateral unnest(x.periodes) p(periode)
),
periodes as (
  select eps,
         array_agg(distinct periode order by periode) filter (where source = 'KYNTUS') as k_periodes,
         coalesce(array_agg(distinct periode order by periode) filter (where source = 'GRINGOTTS'), '{}') as g_periodes,
         coalesce(array_agg(distinct periode order by periode) filter (where source = 'SYNTHESE'), '{}') as s_periodes,
         bool_and(a_gringotts) filter (where source = 'KYNTUS') as gringotts_complet
  from presence
  group by eps
),
retenue as (
  select distinct on (eps) eps, source, periode, a_synthese
  from presence
  where source in ('GRINGOTTS', 'KYNTUS')
  order by eps, source = 'GRINGOTTS' desc, a_synthese desc, periode
)
select e.eps, e.types,
       r.periode,
       case r.source when 'GRINGOTTS' then 'GRINGOTTS' else 'TECHNOW' end as origine,
       case when e.dans_synthese then 'DANS_SYNTHESE' when r.a_synthese then 'PERDUE' else 'SANS_SYNTHESE' end as statut,
       case when e.chez_gringotts then 'TROUVE' when p.gringotts_complet then 'ABSENT' else 'SANS_FICHIER' end as gringotts,
       e.k_nb, e.k_total, p.k_periodes,
       e.g_total, p.g_periodes,
       e.s_total, p.s_periodes
from eps_technow e
join periodes p on p.eps = e.eps
join retenue r on r.eps = e.eps;

create unique index on intervention (eps);
create index on intervention (statut, periode);
