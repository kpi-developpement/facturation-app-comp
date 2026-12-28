package com.kyntus.croisement.injection;

import com.kyntus.croisement.lecture.*;
import com.kyntus.croisement.lecture.Colonnes.Champ;
import com.kyntus.croisement.lecture.Reconnaissance.Role;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.nio.file.Path;
import java.sql.Connection;
import java.time.LocalDate;
import java.util.*;

/** Lit un fichier : reconnaît chaque feuille, puis envoie ses lignes en base (pas encore actives). */
@Component
class LectureFichier {
    private static final Logger log = LoggerFactory.getLogger(LectureFichier.class);
    private static final int LIGNES_ENTETE = 15;
    private static final int MAX_REJETS = 500;

    private final JdbcClient db;
    private final DataSource ds;
    private final ObjectMapper json;

    LectureFichier(JdbcClient db, DataSource ds, ObjectMapper json) {
        this.db = db;
        this.ds = ds;
        this.json = json;
    }

    void lire(long fichierId, String chemin, Path disque) {
        statut(fichierId, "LECTURE", null);
        String nom = chemin.substring(chemin.lastIndexOf('/') + 1);
        boolean csv = nom.toLowerCase().endsWith(".csv");
        try (Lecteur lecteur = Lecteur.ouvrir(disque, nom)) {
            List<Reconnaissance.Feuille> feuilles = new ArrayList<>();
            for (String f : lecteur.feuilles()) {
                List<LigneBrute> premieres = new ArrayList<>();
                lecteur.lire(f, l -> {
                    premieres.add(l);
                    return premieres.size() < LIGNES_ENTETE;
                });
                feuilles.add(Reconnaissance.feuille(chemin, f, csv, premieres));
            }
            Set<String> copies = copiesProbables(feuilles);
            for (Reconnaissance.Feuille f : feuilles) {
                long id = creerFeuille(fichierId, f, copies.contains(f.nom()));
                if (f.role() == Role.CROISEE) lireLignes(lecteur, id, f);
            }
            boolean utile = feuilles.stream().anyMatch(f -> f.role() == Role.CROISEE);
            statut(fichierId, utile ? "LU" : "NON_COMPRIS",
                    utile ? null : "Aucune feuille avec une colonne EPS et un total");
        } catch (Exception e) {
            log.warn("Lecture impossible : {}", chemin, e);
            db.sql("delete from feuille where fichier_id = ?").param(fichierId).update();
            statut(fichierId, "ERREUR", e instanceof java.io.IOException && e.getMessage() != null
                    ? e.getMessage() : "Lecture interrompue : " + e.getClass().getSimpleName());
        }
    }

    /**
     * Deux feuilles d'un même classeur pour la même source, le même type et la même période : la deuxième
     * est presque toujours une copie de travail (« A (2) »). On garde « A », sinon la première,
     * et on propose les autres comme ignorées. L'utilisateur peut les remettre.
     */
    private static Set<String> copiesProbables(List<Reconnaissance.Feuille> feuilles) {
        Map<String, Reconnaissance.Feuille> gardees = new HashMap<>();
        Set<String> copies = new HashSet<>();
        for (Reconnaissance.Feuille f : feuilles) {
            if (f.role() != Role.CROISEE) continue;
            String cle = f.source() + f.type() + f.periode();
            Reconnaissance.Feuille deja = gardees.get(cle);
            if (deja == null) {
                gardees.put(cle, f);
            } else if (f.nom().strip().equalsIgnoreCase("A")) {
                gardees.put(cle, f);
                copies.add(deja.nom());
            } else {
                copies.add(f.nom());
            }
        }
        return copies;
    }

    private long creerFeuille(long fichierId, Reconnaissance.Feuille f, boolean copie) {
        List<Alerte> alertes = new ArrayList<>(f.alertes());
        if (copie) alertes.add(Alerte.attention("Deuxième feuille du classeur pour la même période : ignorée, sauf si tu la remets"));
        return db.sql("""
                        insert into feuille(fichier_id, nom, role, source, type, periode, periode_lue, ignoree,
                                            colonnes, colonnes_nouvelles, colonnes_absentes, alertes)
                        values (?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?::jsonb, ?::jsonb, ?::jsonb) returning id""")
                .params(fichierId, f.nom(), f.role().name(), f.source(), f.type(), f.periode(), f.periode(), copie,
                        json(f.entetes()), json(f.nouvelles()), json(f.absentes()), json(alertes))
                .query(Long.class).single();
    }

    private void lireLignes(Lecteur lecteur, long feuilleId, Reconnaissance.Feuille f) throws Exception {
        Map<Champ, Integer> ch = f.champs();
        List<String> cles = clesJson(f.entetes());
        Compteur n = new Compteur();
        List<Object[]> rejets = new ArrayList<>();

        try (Connection c = ds.getConnection()) {
            EcritureLignes sortie = new EcritureLignes(c);
            try {
                lecteur.lire(f.nom(), l -> {
                    if (l.num() <= f.ligneEntete()) return true;
                    try {
                        ligne(l, feuilleId, ch, cles, n, rejets, sortie);
                    } catch (java.sql.SQLException e) {
                        throw new EcritureImpossible(e);
                    }
                    return true;
                });
                sortie.terminer();
            } catch (Exception e) {
                sortie.abandonner();
                throw e;
            }
        }

        for (Object[] r : rejets) {
            db.sql("insert into rejet(feuille_id, num, valeur, raison) values (?, ?, ?, ?)").params(r).update();
        }
        db.sql("""
                        update feuille set nb_lignes = ?, nb_rejets = ?, nb_sans_montant = ?, total = ?, mois_rdv = ?, part_rdv = ?,
                                           alertes = alertes || ?::jsonb where id = ?""")
                .params(n.lignes, n.rejets, n.sansMontant, n.total, n.moisRdv(), n.partRdv(), json(alertes(f, n)), feuilleId)
                .update();
    }

    private void ligne(LigneBrute l, long feuilleId, Map<Champ, Integer> ch, List<String> cles, Compteur n,
                       List<Object[]> rejets, EcritureLignes sortie) throws java.sql.SQLException {
        Object cle = l.get(ch.get(Champ.CLE));
        Object brutTotal = l.get(ch.get(Champ.TOTAL));
        String eps = Texte.eps(cle);
        BigDecimal total = Texte.montant(brutTotal);
        if (eps == null) {
            // Une ligne sans EPS et sans montant est du remplissage (formules à 0, mise en forme).
            if (Texte.texte(cle) == null && (total == null || total.signum() == 0)) return;
            n.rejets++;
            if (rejets.size() < MAX_REJETS) {
                String valeur = Texte.texte(cle);
                rejets.add(new Object[]{feuilleId, l.num(), valeur == null ? "total " + total : couper(valeur, 200),
                        valeur == null ? "Pas d'EPS sur cette ligne, sûrement un total" : "Ce n'est pas un numéro EPS"});
            }
            return;
        }

        LocalDate rdv = Texte.date(l.get(ch.get(Champ.DATE_RDV)));
        String periode = Texte.texte(l.get(ch.get(Champ.PERIODE)));
        n.lignes++;
        if (total == null) n.sansMontant++;
        else n.total = n.total.add(total);
        if (rdv != null) n.mois.merge(Periodes.format(rdv.getYear(), rdv.getMonthValue()), 1, Integer::sum);
        if (periode != null) n.periodes.merge(periode, 1, Integer::sum);

        Map<String, Object> donnees = new LinkedHashMap<>();
        for (int i = 0; i < l.cellules().size(); i++) {
            Object v = l.cellules().get(i);
            if (v != null) donnees.put(i < cles.size() ? cles.get(i) : "colonne " + (i + 1), v instanceof LocalDate d ? d.toString() : v);
        }
        sortie.champ(feuilleId).champ(l.num()).champ(eps).champ(rdv).champ(total)
                .champ(Texte.montant(l.get(ch.get(Champ.TOTAL_FINAL))))
                .champ(Texte.montant(l.get(ch.get(Champ.TOTAL_GRINGOTTS))))
                .champ(Texte.texte(l.get(ch.get(Champ.ETAT))))
                .champ(Texte.texte(l.get(ch.get(Champ.REMARQUE))))
                .champ(json(donnees))
                .finLigne();
    }

    private static List<Alerte> alertes(Reconnaissance.Feuille f, Compteur n) {
        List<Alerte> a = new ArrayList<>();
        if (n.lignes == 0) a.add(Alerte.attention("Aucune ligne avec un EPS"));
        if (n.sansMontant > 0) a.add(Alerte.attention(n.sansMontant + " lignes sans montant lisible (#N/A ou texte)"));
        String autres = n.periodes.entrySet().stream()
                .filter(e -> f.periode() != null && !e.getKey().equals(f.periode()))
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed()).limit(3)
                .map(e -> e.getValue() + " en " + couper(e.getKey(), 20)).reduce((x, y) -> x + ", " + y).orElse(null);
        if (autres != null) a.add(Alerte.attention("La colonne PERIODE dit autre chose que le nom : " + autres));
        return a;
    }

    private static List<String> clesJson(List<String> entetes) {
        List<String> r = new ArrayList<>();
        Map<String, Integer> vus = new HashMap<>();
        for (int i = 0; i < entetes.size(); i++) {
            String e = entetes.get(i).isBlank() ? "colonne " + (i + 1) : entetes.get(i);
            int k = vus.merge(e, 1, Integer::sum);
            r.add(k == 1 ? e : e + " (" + k + ")");
        }
        return r;
    }

    private void statut(long id, String statut, String message) {
        db.sql("update fichier set statut = ?, message = ? where id = ?").params(statut, message, id).update();
    }

    private String json(Object o) {
        return json.writeValueAsString(o).replace("\\u0000", "");
    }

    private static String couper(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max) + "…";
    }

    private static final class EcritureImpossible extends RuntimeException {
        EcritureImpossible(Throwable e) {
            super(e);
        }
    }

    private static final class Compteur {
        int lignes, rejets, sansMontant;
        BigDecimal total = BigDecimal.ZERO;
        final Map<String, Integer> mois = new HashMap<>();
        final Map<String, Integer> periodes = new HashMap<>();

        private Map.Entry<String, Integer> principal() {
            return mois.entrySet().stream().max(Map.Entry.comparingByValue()).orElse(null);
        }

        String moisRdv() {
            return principal() == null ? null : principal().getKey();
        }

        Integer partRdv() {
            int somme = mois.values().stream().mapToInt(Integer::intValue).sum();
            return somme == 0 ? null : Math.round(100f * principal().getValue() / somme);
        }
    }
}
