package com.kyntus.croisement.lecture;

import java.util.*;

/**
 * Rôle des colonnes par source. On compare des noms normalisés (Texte.cle), donc la casse,
 * les accents, les espaces et les « _ » ne comptent pas.
 */
public final class Colonnes {
    public enum Champ { CLE, TOTAL, TOTAL_FINAL, TOTAL_GRINGOTTS, DATE_RDV, PERIODE, ETAT, REMARQUE }

    static final Set<String> CLES = Set.of("codeinter", "idinter", "idintervention", "codeintervention",
            "intervention", "eps", "numeps", "numeroeps");

    private static final Map<String, List<String>> TOTAUX = Map.of(
            "KYNTUS", List.of("total", "totalht"),
            "GRINGOTTS", List.of("total", "totalht"),
            "SYNTHESE", List.of("totalvalide", "totalfinal", "total"));

    /** Colonnes vues dans les schémas envoyés. Une colonne hors de cette liste est signalée comme nouvelle. */
    private static final Map<String, Set<String>> CONNUES = Map.of(
            "KYNTUS|RACC", cles("CODE_INTER,Coeff_jour,CODE_TECH,NOM_TECH,PRENOM_TECH,CODE_PARTENAIRE,REF_PARTENAIRE,REF_PTO_CRINST,"
                    + "VILLE,CODE_POSTAL,DEPARTEMENT,MODELE_INTER,NOTES_DIAGNOSTICS,DATE_RDV,ETAT,CODE_RESULTAT,INTERNET_STATUS,"
                    + "PHONE_STATUS,TV_STATUS,PTO_INSTALLED,PTO_INSTALLED_TIC,CATEG_RACC_LOGMNT_REAL,CATEG_RACC_LOGMNT_REAL_TIC,"
                    + "TYPE_EMPLCMNT_PM_REAL,Coeff_zone,SERVICE_SUPPLEMENTAIRE,LIBELLE,OI,ZTD_ZMD,GOULOTTES_EN_METRE,PRIX_HT_GOULOTTE,"
                    + "ETH_EN_METRE,PRIX_HT_ETH,INSTALLATION,MES,MATERIEL,SUPPORT,LOGISTIQUE,DEPLACEMENT,TOTAL,REPETEUR,DIAGWIFI,TVC,"
                    + "PREAPPEL,DEVIS,DATE S S"),
            "KYNTUS|SAV", cles("SAV ISC,MC,Nb MC,CODE_INTER,NB_FIBRE,CODE_TECH,NOM_TECH,PRENOM_TECH,CODE_PARTENAIRE,REF_PARTENAIRE,"
                    + "VILLE,CODE_POSTAL,DEPARTEMENT,MODELE_INTER,NOTES_DIAGNOSTICS,DATE_RDV,ETAT,CODE_RESULTAT,CODE_RESULTAT_TIC,"
                    + "INTERNET_STATUS,PHONE_STATUS,TV_STATUS,PTO_INSTALLED,CAT_RACC_LOGEMENT_REALISE,CAT_RACC_LOGEMENT_REALISE_TIC,"
                    + "TYPE_EMPLCT_PM_REALISE,NBR_CHAMBRE,CHAMBRE_SC,SERVICE_SUPPLEMENTAIRE,LIBELLE,OI,ZTD_ZMD,GOULOTTES_EN_METRE,"
                    + "PRIX_HT_GOULOTTE,ETH_EN_METRE,PRIX_HT_ETH,INSTALLATION,MES,MATERIEL,SUPPORT,LOGISTIQUE,DEPLACEMENT,TOTAL,"
                    + "Non facturable,SAV MC,P_PBO_photo_nacelle"),
            "GRINGOTTS|RACC", cles("idIntervention,etat,periode,SUPPORT,TOTAL,TOTAL_BRUT,TYPE_INSTALLATION"),
            "GRINGOTTS|SAV", cles("idIntervention,etat,periode,SUPPORT,TOTAL,TOTAL_BRUT,TYPE_INSTALLATION"),
            "SYNTHESE|RACC", cles("CODE_FACTURE,ID_INTER,INSTALLATEUR,PERIODE,DATE_RDV,TYPE_INTER_VALIDE,TYPE_RACC_VALIDE,"
                    + "FLAG_COMPLEXE_VALIDE,INSTALLATION_VALIDE,MATERIEL_VALIDE,DEPLACEMENT_VALIDE,MES_VALIDE,SUPPORT_VALIDE,"
                    + "LOGISTIQUE_VALIDE,GOULOTTES_VALIDE,TOTAL_VALIDE,Materiel_final,Total_final,Remarque"),
            "SYNTHESE|SAV", cles("code_facture_ggt,ID_INTER,MAINTENEUR,PERIODE,DATE_RDV,TYPE_INTER_VALIDE,TYPE_PRST_VALIDE,"
                    + "INSTALLATION_gringotts,DEPLACEMENT_gringotts,SUPPORT_gringotts,TOTAL_gringotts,INSTALLATION_VALIDE,"
                    + "DEPLACEMENT_VALIDE,SUPPORT_VALIDE,TOTAL_VALIDE,remarque"));

    /** Colonnes utiles au croisement, signalées si elles manquent (la clé et le total sont, eux, obligatoires). */
    private static final Map<String, List<String>> UTILES = Map.of(
            "KYNTUS", List.of("DATE_RDV", "ETAT"),
            "GRINGOTTS", List.of("etat", "periode"),
            "SYNTHESE", List.of("PERIODE", "DATE_RDV"));

    private static final Set<String> INDICES_SAV = cles("SAV ISC,CODE_RESULTAT_TIC,MAINTENEUR,TYPE_PRST_VALIDE,code_facture_ggt,Non facturable");
    private static final Set<String> INDICES_RACC = cles("REF_PTO_CRINST,Coeff_jour,INSTALLATEUR,TYPE_RACC_VALIDE,CATEG_RACC_LOGMNT_REAL");

    private Colonnes() {}

    private static Set<String> cles(String liste) {
        Set<String> s = new HashSet<>();
        for (String c : liste.split(",")) s.add(Texte.cle(c));
        return Set.copyOf(s);
    }

    /** Index normalisé → première position. */
    static Map<String, Integer> index(List<String> entetes) {
        Map<String, Integer> idx = new LinkedHashMap<>();
        for (int i = 0; i < entetes.size(); i++) {
            String c = Texte.cle(entetes.get(i));
            if (!c.isEmpty()) idx.putIfAbsent(c, i);
        }
        return idx;
    }

    static boolean aCle(Map<String, Integer> idx) {
        return CLES.stream().anyMatch(idx::containsKey);
    }

    static boolean aTotal(Map<String, Integer> idx) {
        return idx.containsKey("total") || idx.containsKey("totalht") || idx.containsKey("totalvalide") || idx.containsKey("totalfinal");
    }

    /** Source d'après les colonnes seules, null si elles ne suffisent pas. */
    static String sourceParColonnes(Map<String, Integer> idx) {
        if (idx.containsKey("totalvalide") || idx.containsKey("typeintervalide")) return "SYNTHESE";
        if (idx.containsKey("idintervention") && idx.containsKey("total")) return "GRINGOTTS";
        if (idx.containsKey("codeinter") && idx.containsKey("total")) return "KYNTUS";
        return null;
    }

    static String typeParColonnes(Map<String, Integer> idx) {
        boolean sav = INDICES_SAV.stream().anyMatch(idx::containsKey);
        boolean racc = INDICES_RACC.stream().anyMatch(idx::containsKey);
        return sav == racc ? null : sav ? "SAV" : "RACC";
    }

    static Map<Champ, Integer> champs(String source, Map<String, Integer> idx) {
        Map<Champ, Integer> m = new EnumMap<>(Champ.class);
        // L'ordre compte quand une feuille a deux colonnes candidates.
        premier(m, Champ.CLE, idx, List.of("codeinter", "idinter", "idintervention", "codeintervention", "intervention", "eps", "numeps", "numeroeps"));
        premier(m, Champ.TOTAL, idx, TOTAUX.get(source));
        premier(m, Champ.TOTAL_FINAL, idx, List.of("totalfinal"));
        premier(m, Champ.TOTAL_GRINGOTTS, idx, List.of("totalgringotts"));
        premier(m, Champ.DATE_RDV, idx, List.of("daterdv"));
        premier(m, Champ.PERIODE, idx, List.of("periode"));
        premier(m, Champ.ETAT, idx, List.of("etat", "typeintervalide"));
        premier(m, Champ.REMARQUE, idx, List.of("remarque", "remarques", "commentaire"));
        return m;
    }

    private static void premier(Map<Champ, Integer> m, Champ champ, Map<String, Integer> idx, List<String> noms) {
        for (String n : noms) {
            Integer i = idx.get(n);
            if (i != null) {
                m.put(champ, i);
                return;
            }
        }
    }

    static List<String> nouvelles(String source, String type, List<String> entetes) {
        if (type == null) return List.of();
        Set<String> connues = CONNUES.getOrDefault(source + "|" + type, Set.of());
        return entetes.stream().filter(e -> !Texte.cle(e).isEmpty() && !connues.contains(Texte.cle(e))).toList();
    }

    static List<String> absentes(String source, Map<String, Integer> idx) {
        return UTILES.get(source).stream().filter(c -> !idx.containsKey(Texte.cle(c))).toList();
    }
}
