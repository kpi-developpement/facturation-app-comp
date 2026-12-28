package com.kyntus.croisement.consultation;

import com.kyntus.croisement.config.Erreurs.Refus;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.util.*;

/** Les filtres de la liste, transformés en SQL paramétré. Partagé par l'écran et l'export. */
public record Filtre(String q, String type, String periode, String categorie, String source,
                     Boolean avecMontant, BigDecimal montantMin, String tri) {

    private static final Map<String, String> TRIS = Map.of(
            "enjeu", "valeur desc nulls last, c.eps, c.type",
            "eps", "c.eps, c.type",
            "periode", "c.periodes[1], c.eps, c.type",
            "periodeDesc", "c.periodes[1] desc, c.eps, c.type");

    record Requete(String sql, Map<String, Object> params) {}

    public Filtre {
        if (categorie != null && !categorie.equals("ANOMALIE")
                && Arrays.stream(Categorie.values()).noneMatch(c -> c.name().equals(categorie))) {
            throw new Refus(HttpStatus.BAD_REQUEST, "Catégorie inconnue.");
        }
    }

    Filtre avecCategorie(Categorie c) {
        return new Filtre(q, type, periode, c.name(), source, avecMontant, montantMin, tri);
    }

    private boolean parCategorie() {
        return categorie != null && !categorie.equals("ANOMALIE");
    }

    /** Colonnes communes : toute la grille, plus « valeur » (montant de l'anomalie filtrée) et « detail ». */
    Requete requete(String selection, boolean trier) {
        Map<String, Object> p = new HashMap<>();
        StringBuilder w = new StringBuilder(" where true");
        String from;
        if (parCategorie()) {
            StringBuilder aw = new StringBuilder("categorie = :categorie");
            p.put("categorie", categorie);
            if (source != null) {
                aw.append(" and source = :source");
                p.put("source", source);
            }
            if (periode != null) aw.append(" and :periode = any(periodes)");
            from = " from croisement c join (select eps, type, max(montant) as valeur, string_agg(detail, ' ; ' order by id) as detail"
                    + " from anomalie where " + aw + " group by eps, type) a on a.eps = c.eps and a.type = c.type";
        } else {
            from = " from (select x.*, coalesce(enjeu, montant) as valeur, null::text as detail from croisement x) c";
            if ("ANOMALIE".equals(categorie)) w.append(" and c.anomalies <> '{}'");
            if (source != null) {
                w.append(" and case :source when 'KYNTUS' then c.k_nb when 'GRINGOTTS' then c.g_nb else c.s_nb end > 0");
                p.put("source", source);
            }
            if (periode != null) w.append(" and :periode = any(c.periodes)");
        }
        if (periode != null) p.put("periode", periode);
        if (type != null) {
            w.append(" and c.type = :type");
            p.put("type", type);
        }
        if (Boolean.TRUE.equals(avecMontant)) w.append(" and abs(valeur) > 0");
        if (montantMin != null) {
            w.append(" and abs(valeur) >= :montantMin");
            p.put("montantMin", montantMin);
        }
        recherche(w, p);
        String ordre = trier ? " order by " + TRIS.getOrDefault(tri == null ? "enjeu" : tri, TRIS.get("enjeu")) : "";
        return new Requete("select " + selection + from + w + ordre, p);
    }

    /** Un bout de numéro, ou toute une liste collée depuis Excel. */
    private void recherche(StringBuilder w, Map<String, Object> p) {
        if (q == null || q.isBlank()) return;
        List<String> mots = Arrays.stream(q.strip().split("[\\s,;]+")).filter(m -> !m.equalsIgnoreCase("EPS")).toList();
        List<String> chiffres = mots.stream().map(m -> m.replaceAll("\\D", "")).filter(m -> !m.isEmpty()).toList();
        if (chiffres.isEmpty()) {
            w.append(" and false");
        } else if (chiffres.size() == 1) {
            w.append(" and c.eps like :q");
            p.put("q", "%" + chiffres.get(0) + "%");
        } else {
            w.append(" and c.eps in (:liste)");
            p.put("liste", chiffres.stream().limit(5000).map(c -> "EPS-" + "0".repeat(Math.max(0, 10 - c.length())) + c).toList());
        }
    }
}
