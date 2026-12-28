package com.kyntus.croisement.lecture;

import com.kyntus.croisement.lecture.Colonnes.Champ;
import com.kyntus.croisement.lecture.Reconnaissance.Role;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ReconnaissanceTest {
    private static final String RACINE = "Projet croisement synthèses Ouail/Projet croisement synthèses Ouail/";
    private static final String RACC = RACINE + "Facture KYNTUS TECNOW RACC 2025-2026/";
    private static final String SAV = RACINE + "Facture KYNTUS TECNOW SAV 2025-2026/";

    private static LigneBrute ligne(int num, String... v) {
        return new LigneBrute(num, Arrays.asList((Object[]) v));
    }

    private static Reconnaissance.Feuille lire(String chemin, String feuille, String... entetes) {
        return Reconnaissance.feuille(chemin, feuille, chemin.endsWith(".csv"), List.of(ligne(1, entetes)));
    }

    /** Les noms de dossiers relevés dans la vidéo. */
    @ParameterizedTest
    @CsvSource({
            "01 - JANVIER 2026/FACTURE JANVIER.xlsx, 2026-M01",
            "04 - ARIL 2026/FACTURE.xlsx, 2026-M04",
            "06 - JUIN 2025/FACTURE JUIN.xlsx, 2025-M06",
            "08 - Aout 2025/facture août.xlsx, 2025-M08",
            "12 - DECEMBRE 2025/FACTURE DECEMBRE.xlsx, 2025-M12"})
    void periodesRacc(String fin, String periode) {
        var f = lire(RACC + fin, "A", "CODE_INTER", "Coeff_jour", "TOTAL");
        assertEquals(Role.CROISEE, f.role());
        assertEquals("KYNTUS", f.source());
        assertEquals("RACC", f.type());
        assertEquals(periode, f.periode());
        assertTrue(f.alertes().isEmpty(), () -> f.alertes().toString());
    }

    @ParameterizedTest
    @CsvSource({"2025/M9/Facture.xlsx, 2025-M09", "2025/SAV M10/Facture SAV M10.xlsx, 2025-M10", "2026/SAV M01-2026/Facture SAV M01-2026.xlsx, 2026-M01"})
    void periodesSav(String fin, String periode) {
        var f = lire(SAV + fin, "A", "SAV ISC", "CODE_INTER", "TOTAL");
        assertEquals("SAV", f.type());
        assertEquals(periode, f.periode());
    }

    @Test
    void synthese() {
        var f = lire(RACINE + "Synthèses/Synthèse RACC & SAV 2025.xlsx", "SAV_M08", "code_facture_ggt", "ID_INTER", "TOTAL_gringotts", "TOTAL_VALIDE");
        assertEquals(List.of("SYNTHESE", "SAV", "2025-M08"), List.of(f.source(), f.type(), f.periode()));
        assertEquals(3, f.champs().get(Champ.TOTAL));
        assertEquals(2, f.champs().get(Champ.TOTAL_GRINGOTTS));
    }

    @Test
    void gringottsRaccEtSav() {
        var r = lire(RACINE + "Factures GRINGOTTS/RACC 2025-M07.csv", "CSV", "idIntervention", "etat", "periode", "TOTAL");
        assertEquals(List.of("GRINGOTTS", "RACC", "2025-M07"), List.of(r.source(), r.type(), r.periode()));
        assertEquals("SAV", lire(RACINE + "Factures GRINGOTTS/SAV 2025-M07.csv", "CSV", "idIntervention", "TOTAL").type());
    }

    @Test
    void feuillesAnnexesPasCroisees() {
        assertEquals(Role.ANNEXE, lire(RACC + "01 - JANVIER 2026/F.xlsx", "MES", "CODE_INTER", "DIAG WIFI", "MT").role());
        assertEquals(Role.ANNEXE, lire(SAV + "2026/SAV M01-2026/F.xlsx", "Non facturable", "CODE_RESULTAT", "Description").role());
        assertEquals(Role.NON_COMPRISE, lire(RACINE + "Synthèses/Synthèse 2026.xlsx", "RACC_M01", "ID_INTER", "PERIODE").role());
    }

    @Test
    void contradictionsSignalees() {
        assertFalse(lire(RACC + "02 - FEVRIER 2026/FACTURE MARS.xlsx", "A", "CODE_INTER", "TOTAL").alertes().isEmpty());
        assertFalse(lire(RACC + "02 - FEVRIER 2026/F.xlsx", "A", "SAV ISC", "CODE_INTER", "TOTAL").alertes().isEmpty());
        assertFalse(lire(RACINE + "Factures GRINGOTTS/RACC 2026-M01.xlsx", "A", "CODE_INTER", "TOTAL").alertes().isEmpty());
    }

    @Test
    void enteteDecaleEtColonneNouvelle() {
        var f = Reconnaissance.feuille(RACC + "03 - MARS 2026/F.xlsx", "A", false,
                List.of(ligne(1, "Facture mars"), ligne(3, "code inter", "Total", "BONUS")));
        assertEquals(3, f.ligneEntete());
        assertEquals(List.of("BONUS"), f.nouvelles());
    }

    @Test
    void numerosEps() {
        for (String s : List.of("EPS-0016399521", " eps-0016399521 ", "EPS 16399521", "0016399521")) assertEquals("EPS-0016399521", Texte.eps(s));
        assertEquals("EPS-0016399521", Texte.eps(new BigDecimal("16399521")));
        for (String s : List.of("A VERIFIER", "#N/A", "", "SAV-FTTH0010130214")) assertNull(Texte.eps(s));
    }

    @Test
    void montants() {
        assertEquals(new BigDecimal("68.16"), Texte.montant("68,16"));
        assertEquals(new BigDecimal("1234.56"), Texte.montant("1 234,56 €"));
        assertEquals(new BigDecimal("1234.56"), Texte.montant("1.234,56"));
        assertEquals(new BigDecimal("-5.00"), Texte.montant("-5"));
        assertNull(Texte.montant("#N/A"));
        assertNull(Texte.montant(true));
    }

    @Test
    void moisParNom() {
        assertNull(Periodes.parNom("décompte marseille"));
        assertEquals(12, Periodes.parNom("DECEMBRE"));
        assertEquals(8, Periodes.parNom("août"));
        assertEquals(6, Periodes.parNom("juin"));
    }
}
