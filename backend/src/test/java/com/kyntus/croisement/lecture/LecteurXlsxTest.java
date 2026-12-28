package com.kyntus.croisement.lecture;

import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class LecteurXlsxTest {
    @TempDir
    Path dossier;

    @Test
    void typesDeCellules() throws Exception {
        Path f = dossier.resolve("t.xlsx");
        try (Workbook wb = new XSSFWorkbook()) {
            Sheet s = wb.createSheet("A");
            CellStyle date = wb.createCellStyle();
            date.setDataFormat(wb.createDataFormat().getFormat("dd/mm/yyyy"));
            Row r = s.createRow(4);
            r.createCell(1).setCellValue("texte");
            r.createCell(2).setCellValue(92.46);
            r.createCell(3).setCellValue(true);
            r.createCell(4).setCellErrorValue(FormulaError.NA.getCode());
            Cell d = r.createCell(5);
            d.setCellValue(LocalDate.of(2025, 7, 30));
            d.setCellStyle(date);
            Cell somme = r.createCell(6);
            somme.setCellFormula("C5*2");
            wb.getCreationHelper().createFormulaEvaluator().evaluateFormulaCell(somme);
            s.createRow(9).createCell(0).setCellStyle(date); // mise en forme sans valeur
            try (var out = Files.newOutputStream(f)) {
                wb.write(out);
            }
        }
        List<LigneBrute> lignes = new ArrayList<>();
        try (Lecteur l = Lecteur.ouvrir(f, "t.xlsx")) {
            assertEquals(List.of("A"), l.feuilles());
            l.lire("A", x -> lignes.add(x));
        }
        assertEquals(1, lignes.size());
        LigneBrute r = lignes.get(0);
        assertEquals(5, r.num());
        assertNull(r.get(0));
        assertEquals("texte", r.get(1));
        assertEquals(new BigDecimal("92.46"), r.get(2));
        assertEquals(true, r.get(3));
        assertEquals("#N/A", r.get(4));
        assertEquals(LocalDate.of(2025, 7, 30), r.get(5));
        assertEquals(new BigDecimal("184.92"), r.get(6));
    }

    @Test
    void fichierAbime() throws IOException {
        Path f = Files.writeString(dossier.resolve("x.xlsx"), "pas un excel");
        assertThrows(IOException.class, () -> Lecteur.ouvrir(f, "x.xlsx"));
    }

    @Test
    void csvWindows() throws IOException {
        Path f = dossier.resolve("t.csv");
        Files.write(f, "\"idIntervention\";état;TOTAL\r\nEPS-0012479446;VALIDÉE;68,16\r\n\r\n".getBytes("windows-1252"));
        List<LigneBrute> lignes = new ArrayList<>();
        try (Lecteur l = Lecteur.ouvrir(f, "t.csv")) {
            l.lire("CSV", x -> lignes.add(x));
        }
        assertEquals(2, lignes.size());
        assertEquals("état", lignes.get(0).get(1));
        assertEquals("68,16", lignes.get(1).get(2));
    }
}
