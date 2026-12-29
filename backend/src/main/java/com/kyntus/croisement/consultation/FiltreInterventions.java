package com.kyntus.croisement.consultation;

import com.kyntus.croisement.config.Erreurs.Refus;
import org.springframework.http.HttpStatus;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Filtres de la page « Interventions perdues ». Une valeur inconnue est refusée plutôt qu'ignorée. */
public record FiltreInterventions(String q, String type, String statut, String periode, String gringotts, String montant, String tri) {
    /** Une intervention sans montant lisible est rangée avec celles à 0 €. */
    static final String A_ZERO = "coalesce(k_total, 0) = 0";

    private static final Map<String, String> TRIS = Map.of(
            "montant", "k_total desc nulls last, eps",
            "eps", "eps",
            "periode", "periode, eps",
            "periodeDesc", "periode desc, eps");

    public FiltreInterventions {
        verifier(type, List.of("RACC", "SAV"));
        verifier(statut, List.of("PERDUE", "DANS_SYNTHESE", "SANS_SYNTHESE", "TOUT"));
        verifier(gringotts, List.of("TROUVE", "ABSENT", "SANS_FICHIER", "NON_TROUVE"));
        verifier(montant, List.of("AVEC", "ZERO"));
        if (statut == null) statut = "PERDUE";
    }

    private static void verifier(String valeur, List<String> permises) {
        if (valeur != null && !permises.contains(valeur)) throw new Refus(HttpStatus.BAD_REQUEST, "Filtre inconnu : " + valeur);
    }

    record Where(String sql, Map<String, Object> params) {}

    /** Ce qui vaut pour toute la page, comparaison par mois comprise. */
    Where commun() {
        StringBuilder w = new StringBuilder(" where true");
        Map<String, Object> p = new HashMap<>();
        if (type != null) {
            w.append(" and :type = any(types)");
            p.put("type", type);
        }
        if (gringotts != null) {
            if ("NON_TROUVE".equals(gringotts)) {
                w.append(" and gringotts <> 'TROUVE'");
            } else {
                w.append(" and gringotts = :gringotts");
                p.put("gringotts", gringotts);
            }
        }
        if ("AVEC".equals(montant)) w.append(" and not (").append(A_ZERO).append(")");
        if ("ZERO".equals(montant)) w.append(" and ").append(A_ZERO);
        Recherche.ajouter(q, "eps", w, p);
        return new Where(w.toString(), p);
    }

    /** La liste ajoute le statut (sauf en vue TOUT) et le mois choisi. */
    Where liste() {
        Where c = commun();
        StringBuilder w = new StringBuilder(c.sql);
        if (!"TOUT".equals(statut)) {
            w.append(" and statut = :statut");
            c.params.put("statut", statut);
        }
        if (periode != null) {
            w.append(" and periode = :periode");
            c.params.put("periode", periode);
        }
        return new Where(w.toString(), c.params);
    }

    String ordre() {
        return " order by " + TRIS.getOrDefault(tri == null ? "montant" : tri, TRIS.get("montant"));
    }
}
