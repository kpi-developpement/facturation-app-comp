package com.kyntus.croisement.consultation;

/** Les libellés sont partagés par l'API et l'export Excel. L'ordre est celui de l'affichage. */
public enum Categorie {
    MANQUANT("Manquants", "L'EPS est dans au moins une source et absent d'une autre, qui a pourtant un fichier pour cette période."),
    DOUBLON_PERIODE("Doublons entre périodes", "Le même EPS est dans deux périodes ou plus de la même source."),
    DOUBLON_FICHIER("Doublons même période", "Le même EPS a plusieurs lignes dans la même source et la même période."),
    RACC_ET_SAV("RACC et SAV", "Le même EPS est à la fois en RACC et en SAV."),
    DEJA_FACTURE("Déjà facturés", "La remarque de la Synthèse dit que l'intervention a déjà été facturée ou validée avant."),
    ECART_MONTANT("Écarts de montant", "Le total de l'EPS n'est pas le même partout."),
    PERIODE_DECALEE("Périodes décalées", "L'EPS est bien dans les deux sources, mais pas dans le même mois.");

    public final String libelle;
    public final String explication;

    Categorie(String libelle, String explication) {
        this.libelle = libelle;
        this.explication = explication;
    }
}
