package com.kyntus.croisement.lecture;

import com.kyntus.croisement.lecture.Colonnes.Champ;

import java.util.*;

/** Dit ce qu'est une feuille à partir de son chemin, de son nom et de ses colonnes. */
public final class Reconnaissance {
    public enum Role { CROISEE, ANNEXE, NON_COMPRISE }

    public record Feuille(String nom, Role role, String source, String type, String periode, int ligneEntete,
                          List<String> entetes, Map<Champ, Integer> champs, List<String> nouvelles,
                          List<String> absentes, List<Alerte> alertes) {}

    private Reconnaissance() {}

    /** @param premieres les premières lignes de la feuille (l'en-tête n'est pas toujours en ligne 1) */
    public static Feuille feuille(String chemin, String nomFeuille, boolean csv, List<LigneBrute> premieres) {
        List<String> segments = segments(chemin);
        LigneBrute entete = trouverEntete(premieres);
        List<String> entetes = entete == null ? List.of() : noms(entete);
        Map<String, Integer> idx = Colonnes.index(entetes);

        String sourceDossier = sourceParChemin(segments);
        List<Alerte> alertes = new ArrayList<>();

        if (entete == null || !Colonnes.aCle(idx) || !Colonnes.aTotal(idx)) {
            boolean attendue = csv || Texte.cle(nomFeuille).matches("(racc|sav)m\\d{1,2}") || Texte.cle(nomFeuille).equals("a");
            if (attendue) {
                alertes.add(Alerte.attention(entete == null || !Colonnes.aCle(idx)
                        ? "Colonne EPS introuvable (CODE_INTER, ID_INTER ou idIntervention)"
                        : "Colonne du total introuvable (TOTAL ou TOTAL_VALIDE)"));
            }
            return new Feuille(nomFeuille, attendue ? Role.NON_COMPRISE : Role.ANNEXE, sourceDossier, null, null, 0,
                    entetes, Map.of(), List.of(), List.of(), alertes);
        }

        String source = Colonnes.sourceParColonnes(idx);
        if (source == null) source = sourceDossier;
        if (source == null) {
            alertes.add(Alerte.attention("Ni le dossier ni les colonnes ne disent si c'est KYNTUS, GRINGOTTS ou Synthèse"));
            return new Feuille(nomFeuille, Role.NON_COMPRISE, null, null, null, entete.num(), entetes, Map.of(),
                    List.of(), List.of(), alertes);
        }
        if (sourceDossier != null && !sourceDossier.equals(source)) {
            alertes.add(Alerte.attention("Rangé dans le dossier " + sourceDossier + ", mais les colonnes sont celles de " + source));
        }

        List<String> avecFeuille = new ArrayList<>();
        if (!csv) avecFeuille.add(nomFeuille);
        avecFeuille.addAll(segments);

        String typeNom = typeParNom(avecFeuille);
        String typeColonnes = Colonnes.typeParColonnes(idx);
        String type = typeNom != null ? typeNom : typeColonnes;
        if (typeNom != null && typeColonnes != null && !typeNom.equals(typeColonnes)) {
            alertes.add(Alerte.attention("Le nom dit " + typeNom + ", mais les colonnes ressemblent à du " + typeColonnes));
        }

        Periodes.Resultat p = Periodes.trouver(avecFeuille);
        p.conflits().forEach(c -> alertes.add(Alerte.attention(c)));

        return new Feuille(nomFeuille, Role.CROISEE, source, type, p.periode(), entete.num(), entetes,
                Colonnes.champs(source, idx), Colonnes.nouvelles(source, type, entetes), Colonnes.absentes(source, idx), alertes);
    }

    private static LigneBrute trouverEntete(List<LigneBrute> lignes) {
        LigneBrute partielle = null;
        for (LigneBrute l : lignes) {
            Map<String, Integer> idx = Colonnes.index(noms(l));
            if (Colonnes.aCle(idx) && Colonnes.aTotal(idx)) return l;
            if (partielle == null && idx.size() > 1) partielle = l;
        }
        return partielle;
    }

    static List<String> noms(LigneBrute l) {
        List<String> r = new ArrayList<>();
        for (Object v : l.cellules()) {
            String t = Texte.texte(v);
            r.add(t == null ? "" : t);
        }
        return r;
    }

    /** Du fichier (sans extension) vers la racine. */
    static List<String> segments(String chemin) {
        List<String> s = new ArrayList<>(Arrays.asList(chemin.replace('\\', '/').split("/")));
        s.removeIf(String::isBlank);
        Collections.reverse(s);
        if (!s.isEmpty()) s.set(0, s.get(0).replaceFirst("\\.[A-Za-z]{3,4}$", ""));
        return s;
    }

    /**
     * On part du fichier et on remonte. « Synthèses » doit être au début du nom : le dossier racine
     * s'appelle « Projet croisement synthèses … » et contient toutes les sources.
     */
    static String sourceParChemin(List<String> segments) {
        for (String seg : segments) {
            String c = Texte.cle(seg);
            if (c.contains("gringot")) return "GRINGOTTS";
            if (c.startsWith("synth")) return "SYNTHESE";
            if (c.contains("kyntus") || c.contains("technow") || c.contains("tecnow")) return "KYNTUS";
        }
        return null;
    }

    static String typeParNom(List<String> segments) {
        for (String seg : segments) {
            String s = " " + Texte.sansAccents(seg).replaceAll("[^a-z0-9]+", " ") + " ";
            boolean racc = s.contains(" racc ") || s.contains(" raccordement ");
            boolean sav = s.contains(" sav ");
            if (racc != sav) return racc ? "RACC" : "SAV";
        }
        return null;
    }
}
