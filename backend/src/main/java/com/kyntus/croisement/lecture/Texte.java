package com.kyntus.croisement.lecture;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Normalizer;
import java.time.LocalDate;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Petites conversions tolérantes : les fichiers changent d'écriture d'un mois à l'autre. */
public final class Texte {
    private static final Pattern EPS = Pattern.compile("^(?:EPS)?[\\s_-]*(\\d{6,12})$");
    private static final Pattern DATE_ISO = Pattern.compile("^(\\d{4})-(\\d{1,2})-(\\d{1,2})(?:[T ].*)?$");
    private static final Pattern DATE_FR = Pattern.compile("^(\\d{1,2})/(\\d{1,2})/(\\d{4})(?: .*)?$");

    private Texte() {}

    public static String sansAccents(String s) {
        return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
    }

    /** « Total_final », « total_final » et « TOTAL FINAL » donnent la même clé : totalfinal. */
    public static String cle(String s) {
        return s == null ? "" : sansAccents(s).replaceAll("[^a-z0-9]", "");
    }

    /** EPS-0016399521, eps 16399521 ou 0016399521 → EPS-0016399521. Null si ce n'est pas un EPS. */
    public static String eps(Object valeur) {
        if (valeur == null) return null;
        String s = valeur instanceof BigDecimal n ? n.toPlainString() : valeur.toString();
        s = s.replace('\u00a0', ' ').strip().toUpperCase(Locale.ROOT);
        Matcher m = EPS.matcher(s);
        if (!m.matches()) return null;
        String chiffres = m.group(1);
        return "EPS-" + "0".repeat(Math.max(0, 10 - chiffres.length())) + chiffres;
    }

    /** 68,16 ; 1 234,56 € ; 92.46 → 2 décimales. #N/A, texte ou vide → null. */
    public static BigDecimal montant(Object valeur) {
        if (valeur instanceof BigDecimal n) return n.setScale(2, RoundingMode.HALF_UP);
        if (!(valeur instanceof String brut)) return null;
        String s = brut.replaceAll("[\\s\\u00a0\\u202f€]", "");
        if (s.isEmpty()) return null;
        int virgule = s.lastIndexOf(','), point = s.lastIndexOf('.');
        if (virgule >= 0 && point >= 0) {
            s = virgule > point ? s.replace(".", "").replace(',', '.') : s.replace(",", "");
        } else if (virgule >= 0) {
            s = s.replace(',', '.');
        }
        try {
            return new BigDecimal(s).setScale(2, RoundingMode.HALF_UP);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    public static LocalDate date(Object valeur) {
        if (valeur instanceof LocalDate d) return d;
        if (!(valeur instanceof String s)) return null;
        s = s.strip();
        try {
            Matcher m = DATE_ISO.matcher(s);
            if (m.matches()) return LocalDate.of(entier(m, 1), entier(m, 2), entier(m, 3));
            m = DATE_FR.matcher(s);
            if (m.matches()) return LocalDate.of(entier(m, 3), entier(m, 2), entier(m, 1));
        } catch (java.time.DateTimeException e) {
            return null;
        }
        return null;
    }

    private static int entier(Matcher m, int g) {
        return Integer.parseInt(m.group(g));
    }

    public static String texte(Object valeur) {
        if (valeur == null) return null;
        String s = valeur instanceof BigDecimal n ? n.toPlainString() : valeur.toString();
        s = s.strip();
        return s.isEmpty() ? null : s;
    }
}
