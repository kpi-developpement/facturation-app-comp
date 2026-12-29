package com.kyntus.croisement.consultation;

import org.springframework.http.*;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** Technow contre Synthèse. Les règles sont dans V2__interventions_perdues.sql. */
@RestController
@RequestMapping("/api/interventions")
class InterventionsController {
    static final String COLONNES = "eps, types, periode, origine, statut, gringotts, k_nb, k_total, k_periodes, g_total, g_periodes, s_total, s_periodes";

    private final JdbcClient db;
    private final ExportInterventions export;

    InterventionsController(JdbcClient db, ExportInterventions export) {
        this.db = db;
        this.export = export;
    }

    /** technow = dansSynthese + perdues + sansSynthese, pour chaque mois comme pour le total. */
    public record Mois(String periode, int technow, BigDecimal montantTechnow,
                       int dansSynthese, BigDecimal montantSynthese, BigDecimal montantTechnowSynthese,
                       int perdues, int perduesZero, BigDecimal montantPerdu,
                       int perduesGringotts, BigDecimal montantPerduGringotts,
                       int perduesNiSyntheseNiGringotts, BigDecimal montantPerduNiSyntheseNiGringotts,
                       int sansSynthese, BigDecimal montantSansSynthese) {}

    /** Les interventions perdues, selon ce que Gringotts en sait. */
    public record ParGringotts(String gringotts, int nb, BigDecimal montant) {}

    /** Répartition analytique par type d'intervention (RACC / SAV). */
    public record ParType(String type, int technow, BigDecimal montantTechnow,
                          int dansSynthese, BigDecimal montantSynthese,
                          int perdues, BigDecimal montantPerdu,
                          int perduesGringotts, int perduesIntrouvables) {}

    record Comparaison(boolean vide, List<Mois> mois, List<ParGringotts> perdues, List<ParType> parType) {}

    @PostMapping("/comparaison")
    Comparaison comparaison(@RequestBody FiltreInterventions filtre) {
        boolean vide = !db.sql("select exists (select 1 from intervention)").query(Boolean.class).single();
        return new Comparaison(vide, mois(db, filtre), parGringotts(filtre), parType(filtre));
    }

    static List<Mois> mois(JdbcClient db, FiltreInterventions filtre) {
        FiltreInterventions.Where w = filtre.commun();
        return db.sql("""
                select periode, count(*)::int as technow,
                       coalesce(sum(k_total), 0) as montant_technow,
                       (count(*) filter (where statut = 'DANS_SYNTHESE'))::int as dans_synthese,
                       coalesce(sum(s_total) filter (where statut = 'DANS_SYNTHESE'), 0) as montant_synthese,
                       coalesce(sum(k_total) filter (where statut = 'DANS_SYNTHESE'), 0) as montant_technow_synthese,
                       (count(*) filter (where statut = 'PERDUE'))::int as perdues,
                       (count(*) filter (where statut = 'PERDUE' and %s))::int as perdues_zero,
                       coalesce(sum(k_total) filter (where statut = 'PERDUE'), 0) as montant_perdu,
                       (count(*) filter (where statut = 'PERDUE' and gringotts = 'TROUVE'))::int as perdues_gringotts,
                       coalesce(sum(k_total) filter (where statut = 'PERDUE' and gringotts = 'TROUVE'), 0) as montant_perdu_gringotts,
                       (count(*) filter (where statut = 'PERDUE' and gringotts <> 'TROUVE'))::int as perdues_ni_synthese_ni_gringotts,
                       coalesce(sum(k_total) filter (where statut = 'PERDUE' and gringotts <> 'TROUVE'), 0) as montant_perdu_ni_synthese_ni_gringotts,
                       (count(*) filter (where statut = 'SANS_SYNTHESE'))::int as sans_synthese,
                       coalesce(sum(k_total) filter (where statut = 'SANS_SYNTHESE'), 0) as montant_sans_synthese
                from intervention""".formatted(FiltreInterventions.A_ZERO) + w.sql() + " group by periode order by periode")
                .params(w.params()).query(Mois.class).list();
    }

    /** Sans le filtre Gringotts lui-même : ses trois choix gardent leur nombre quand on en prend un. */
    private List<ParGringotts> parGringotts(FiltreInterventions f) {
        FiltreInterventions.Where w = new FiltreInterventions(f.q(), f.type(), null, null, null, f.montant(), null).commun();
        return db.sql("select gringotts, count(*)::int as nb, coalesce(sum(k_total), 0) as montant from intervention"
                + w.sql() + " and statut = 'PERDUE' group by gringotts").params(w.params()).query(ParGringotts.class).list();
    }

    /** Sans le filtre Type lui-même pour comparer RACC et SAV côte à côte. */
    private List<ParType> parType(FiltreInterventions f) {
        FiltreInterventions.Where w = new FiltreInterventions(f.q(), null, null, null, f.gringotts(), f.montant(), null).commun();
        return db.sql("""
                select t as type,
                       count(*)::int as technow,
                       coalesce(sum(k_total), 0) as montant_technow,
                       (count(*) filter (where statut = 'DANS_SYNTHESE'))::int as dans_synthese,
                       coalesce(sum(s_total) filter (where statut = 'DANS_SYNTHESE'), 0) as montant_synthese,
                       (count(*) filter (where statut = 'PERDUE'))::int as perdues,
                       coalesce(sum(k_total) filter (where statut = 'PERDUE'), 0) as montant_perdu,
                       (count(*) filter (where statut = 'PERDUE' and gringotts = 'TROUVE'))::int as perdues_gringotts,
                       (count(*) filter (where statut = 'PERDUE' and gringotts <> 'TROUVE'))::int as perdues_introuvables
                from intervention cross join lateral unnest(types) as t""" + w.sql() + " group by t order by t")
                .params(w.params()).query(ParType.class).list();
    }

    public record Intervention(String eps, String[] types, String periode, String origine, String statut, String gringotts,
                               int kNb, BigDecimal kTotal, String[] kPeriodes, BigDecimal gTotal, String[] gPeriodes,
                               BigDecimal sTotal, String[] sPeriodes) {}

    static final RowMapper<Intervention> MAPPER = (rs, i) -> new Intervention(rs.getString("eps"), LigneEps.liste(rs, "types"),
            rs.getString("periode"), rs.getString("origine"), rs.getString("statut"), rs.getString("gringotts"),
            rs.getInt("k_nb"), rs.getBigDecimal("k_total"), LigneEps.liste(rs, "k_periodes"),
            rs.getBigDecimal("g_total"), LigneEps.liste(rs, "g_periodes"),
            rs.getBigDecimal("s_total"), LigneEps.liste(rs, "s_periodes"));

    record Page(long total, BigDecimal montant, List<Intervention> lignes) {}

    record Somme(long total, BigDecimal montant) {}

    @PostMapping
    Page liste(@RequestBody FiltreInterventions filtre, @RequestParam(defaultValue = "0") int page) {
        FiltreInterventions.Where w = filtre.liste();
        Somme s = page > 0 ? new Somme(-1, null) : db.sql("select count(*) as total, coalesce(sum(k_total), 0) as montant from intervention" + w.sql())
                .params(w.params()).query(Somme.class).single();
        List<Intervention> lignes = db.sql("select " + COLONNES + " from intervention" + w.sql() + filtre.ordre()
                        + " limit " + ConsultationController.PAGE + " offset " + (long) Math.max(0, page) * ConsultationController.PAGE)
                .params(w.params()).query(MAPPER).list();
        return new Page(s.total, s.montant, lignes);
    }

    @RequestMapping(path = "/export", method = {RequestMethod.GET, RequestMethod.POST})
    ResponseEntity<StreamingResponseBody> exporter(@ModelAttribute FiltreInterventions filtre) {
        String prefixe = switch (filtre.statut()) {
            case "DANS_SYNTHESE" -> "interventions-ras-synthese";
            case "SANS_SYNTHESE" -> "interventions-sans-synthese";
            case "TOUT" -> "interventions-technow-toutes";
            default -> "interventions-perdues";
        };
        String nom = prefixe + (filtre.periode() == null ? "" : "-" + filtre.periode()) + "-" + LocalDate.now() + ".xlsx";
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(nom).build().toString())
                .body(out -> export.ecrire(filtre, out));
    }
}
