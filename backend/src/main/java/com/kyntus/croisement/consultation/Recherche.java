package com.kyntus.croisement.consultation;

import java.util.Arrays;
import java.util.List;
import java.util.Map;

/** La recherche par EPS : un bout de numéro, ou toute une liste collée depuis Excel. */
final class Recherche {
    private static final int MAX_LISTE = 5000;

    private Recherche() {}

    static void ajouter(String q, String colonne, StringBuilder where, Map<String, Object> params) {
        if (q == null || q.isBlank()) return;
        // « EPS » sert aussi de séparateur : un collage peut perdre ses retours à la ligne.
        List<String> chiffres = Arrays.stream(q.replaceAll("(?i)EPS", " ").split("[\\s,;]+"))
                .map(m -> m.replaceAll("\\D", "")).filter(m -> !m.isEmpty()).toList();
        if (chiffres.isEmpty()) {
            where.append(" and false");
        } else if (chiffres.size() == 1) {
            where.append(" and ").append(colonne).append(" like :q");
            params.put("q", "%" + chiffres.get(0) + "%");
        } else {
            where.append(" and ").append(colonne).append(" in (:liste)");
            params.put("liste", chiffres.stream().limit(MAX_LISTE)
                    .map(c -> "EPS-" + "0".repeat(Math.max(0, 10 - c.length())) + c).toList());
        }
    }
}
