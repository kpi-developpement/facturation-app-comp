package com.kyntus.croisement.lecture;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Trouve la période (2025-M07) dans un nom de feuille, de fichier ou de dossier.
 * Accepte ce qu'on voit vraiment : « 04 - ARIL 2026 », « M9 », « SAV M01-2026 », « RACC 2025-M07 »,
 * « FACTURE JANVIER » (l'année vient alors du dossier).
 */
public final class Periodes {
    private static final Pattern PLAGE = Pattern.compile("20\\d\\d\\s*[-_/a]\\s*20\\d\\d");
    private static final Pattern MOIS_M = Pattern.compile("(?<![a-z0-9])m\\s?(\\d{1,2})(?!\\d)");
    private static final Pattern MOIS_TETE = Pattern.compile("^(\\d{1,2})\\s*[-_. ]\\s*[a-z]");
    private static final Pattern ANNEE = Pattern.compile("(?<!\\d)(20\\d\\d)(?!\\d)");
    /** Abréviation exacte, ou début du nom complet. Rien de plus court : « décompte » n'est pas décembre. */
    private static final String[][] NOMS = {
            {"jan", "janv"}, {"fev", "fevr"}, {"mar", "mars"}, {"avr", "avri"}, {"mai", "mai"}, {"jun", "juin"},
            {"jul", "juil"}, {"aou", "aout"}, {"sep", "sept"}, {"oct", "octo"}, {"nov", "nove"}, {"dec", "dece"}};

    private Periodes() {}

    public record Morceau(Integer mois, Integer annee) {}

    public record Resultat(String periode, List<String> conflits) {}

    static Morceau lire(String segment) {
        String s = PLAGE.matcher(Texte.sansAccents(segment)).replaceAll(" ").replace('_', ' ');
        Matcher a = ANNEE.matcher(s);
        Integer annee = a.find() ? Integer.valueOf(a.group(1)) : null;

        Integer mois = null;
        Matcher m = MOIS_M.matcher(s);
        if (m.find()) mois = valide(m.group(1));
        if (mois == null) {
            Matcher t = MOIS_TETE.matcher(s);
            if (t.find()) mois = valide(t.group(1));
        }
        if (mois == null) mois = parNom(s);
        return new Morceau(mois, annee);
    }

    static Integer parNom(String s) {
        for (String mot : Texte.sansAccents(s).split("[^a-z]+")) {
            for (int i = 0; i < NOMS.length; i++) {
                if (mot.equals(NOMS[i][0])) return i + 1;
                boolean court = NOMS[i][1].length() < 4 || NOMS[i][1].equals("mars") || NOMS[i][1].equals("juin");
                if (court ? mot.equals(NOMS[i][1]) : mot.startsWith(NOMS[i][1])) return i + 1;
            }
        }
        return null;
    }

    private static Integer valide(String n) {
        int v = Integer.parseInt(n);
        return v >= 1 && v <= 12 ? v : null;
    }

    /** segments : du plus précis (feuille, fichier) au plus général (dossier racine). */
    public static Resultat trouver(List<String> segments) {
        Integer mois = null, annee = null;
        String ouMois = null, ouAnnee = null;
        List<String> conflits = new ArrayList<>();
        for (String seg : segments) {
            Morceau p = lire(seg);
            if (p.mois != null) {
                if (mois == null) {
                    mois = p.mois;
                    ouMois = seg;
                } else if (!mois.equals(p.mois)) {
                    conflits.add("Mois différent entre « " + ouMois + " » et « " + seg + " »");
                }
                Integer nom = parNom(seg);
                if (nom != null && !nom.equals(p.mois)) {
                    conflits.add("Dans « " + seg + " », le numéro et le nom du mois ne vont pas ensemble");
                }
            }
            if (p.annee != null) {
                if (annee == null) {
                    annee = p.annee;
                    ouAnnee = seg;
                } else if (!annee.equals(p.annee)) {
                    conflits.add("Année différente entre « " + ouAnnee + " » et « " + seg + " »");
                }
            }
        }
        String periode = mois != null && annee != null ? format(annee, mois) : null;
        return new Resultat(periode, conflits);
    }

    public static String format(int annee, int mois) {
        return "%d-M%02d".formatted(annee, mois);
    }
}
