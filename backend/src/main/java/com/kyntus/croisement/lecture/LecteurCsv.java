package com.kyntus.croisement.lecture;

import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;

import java.io.*;
import java.nio.ByteBuffer;
import java.nio.charset.*;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Predicate;

/** CSV exporté par Gringotts ou ré-enregistré par Excel : UTF-8 ou Windows-1252, séparateur détecté. */
public class LecteurCsv implements Lecteur {
    private final Path fichier;
    private final Charset charset;
    private final char separateur;

    public LecteurCsv(Path fichier) throws IOException {
        this.fichier = fichier;
        byte[] debut;
        try (InputStream in = Files.newInputStream(fichier)) {
            debut = in.readNBytes(256 * 1024);
        }
        this.charset = estUtf8(debut) ? StandardCharsets.UTF_8 : Charset.forName("windows-1252");
        String premiere = new String(debut, charset).split("\\R", 2)[0];
        char meilleur = ';';
        long max = 0;
        for (char c : new char[]{';', '\t', ',', '|'}) {
            long n = premiere.chars().filter(x -> x == c).count();
            if (n > max) {
                max = n;
                meilleur = c;
            }
        }
        this.separateur = meilleur;
    }

    private static boolean estUtf8(byte[] b) {
        // On retire la fin : le tampon peut couper un caractère en deux.
        int n = b.length < 256 * 1024 ? b.length : b.length - 4;
        while (n > 0 && n < b.length && (b[n] & 0xC0) == 0x80) n--;
        try {
            StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(b, 0, n));
            return true;
        } catch (CharacterCodingException e) {
            return false;
        }
    }

    @Override
    public List<String> feuilles() {
        return List.of("CSV");
    }

    @Override
    public void lire(String feuille, Predicate<LigneBrute> visiteur) throws IOException {
        CSVFormat format = CSVFormat.DEFAULT.builder().setDelimiter(separateur).setIgnoreEmptyLines(false).get();
        try (Reader r = Files.newBufferedReader(fichier, charset); CSVParser csv = CSVParser.parse(r, format)) {
            boolean debut = true;
            for (CSVRecord rec : csv) {
                List<Object> cellules = new ArrayList<>(rec.size());
                boolean vide = true;
                for (String v : rec) {
                    if (debut) {
                        v = v.replace("\uFEFF", "");
                        debut = false;
                    }
                    v = v.strip();
                    cellules.add(v.isEmpty() ? null : v);
                    vide &= v.isEmpty();
                }
                if (!vide && !visiteur.test(new LigneBrute((int) csv.getRecordNumber(), cellules))) return;
            }
        } catch (UncheckedIOException e) {
            throw e.getCause();
        }
    }

    @Override
    public void close() {}
}
