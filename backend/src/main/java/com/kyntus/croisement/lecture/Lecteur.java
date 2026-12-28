package com.kyntus.croisement.lecture;

import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import java.util.function.Predicate;

public interface Lecteur extends AutoCloseable {
    List<String> feuilles();

    /** Lit ligne par ligne sans charger la feuille. Les lignes vides sont sautées. Retourner false arrête la lecture. */
    void lire(String feuille, Predicate<LigneBrute> visiteur) throws IOException;

    @Override
    void close() throws IOException;

    static Lecteur ouvrir(Path fichier, String nom) throws IOException {
        return nom.toLowerCase().endsWith(".csv") ? new LecteurCsv(fichier) : new LecteurXlsx(fichier);
    }
}
