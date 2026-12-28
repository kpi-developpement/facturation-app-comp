package com.kyntus.croisement.consultation;

import com.kyntus.croisement.consultation.ConsultationController.Eps;
import org.apache.poi.ss.SpreadsheetVersion;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.streaming.SXSSFSheet;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.util.*;

/** Un onglet par catégorie (ou un seul si un filtre de catégorie est posé), écrit en flux. */
@Component
class ExportExcel {
    private static final String[] TITRES = {"EPS", "Type", "Période", "Kyntus", "Kyntus périodes", "Gringotts", "Gringotts périodes",
            "Synthèse", "Synthèse périodes", "Montant concerné", "Détail"};
    private static final int[] LARGEURS = {17, 7, 20, 13, 20, 13, 20, 13, 20, 17, 80};
    private static final int MAX = SpreadsheetVersion.EXCEL2007.getLastRowIndex();

    private final NamedParameterJdbcTemplate jdbc;
    private final TransactionTemplate tx;

    ExportExcel(NamedParameterJdbcTemplate jdbc, TransactionTemplate tx) {
        // Un JdbcTemplate à part : le fetchSize fait lire PostgreSQL par paquets au lieu de tout charger.
        JdbcTemplate parPaquets = new JdbcTemplate(Objects.requireNonNull(jdbc.getJdbcTemplate().getDataSource()));
        parPaquets.setFetchSize(2000);
        this.jdbc = new NamedParameterJdbcTemplate(parPaquets);
        this.tx = tx;
    }

    private record Styles(CellStyle titre, CellStyle montant, CellStyle rouge, CellStyle gris) {}

    void ecrire(Filtre filtre, OutputStream out) throws IOException {
        try (SXSSFWorkbook wb = new SXSSFWorkbook(200)) {
            wb.setCompressTempFiles(true);
            Styles s = styles(wb);
            List<Categorie> categories = filtre.categorie() == null || filtre.categorie().equals("ANOMALIE") ? List.of(Categorie.values())
                    : filtre.categorie().equals("DOUBLON") ? List.of(Categorie.DOUBLON_PERIODE, Categorie.DOUBLON_FICHIER)
                    : List.of(Categorie.valueOf(filtre.categorie()));
            SXSSFSheet resume = wb.createSheet("Résumé");
            Map<Categorie, Integer> comptes = new LinkedHashMap<>();
            // Une transaction en lecture : tous les onglets voient le même croisement, et le curseur reste en flux.
            tx.executeWithoutResult(t -> {
                for (Categorie c : categories) comptes.put(c, onglet(wb, s, c, filtre));
            });
            resumer(resume, s, comptes, filtre);
            wb.write(out);
        }
    }

    private int onglet(SXSSFWorkbook wb, Styles s, Categorie c, Filtre filtre) {
        SXSSFSheet f = wb.createSheet(c.libelle);
        Row tete = f.createRow(0);
        for (int i = 0; i < TITRES.length; i++) {
            Cell cell = tete.createCell(i);
            cell.setCellValue(TITRES[i]);
            cell.setCellStyle(s.titre);
            f.setColumnWidth(i, LARGEURS[i] * 256);
        }
        f.createFreezePane(1, 1);

        Filtre.Requete r = filtre.avecCategorie(c).requete(ConsultationController.COLONNES, true);
        int[] n = {0};
        jdbc.query(r.sql(), r.params(), rs -> {
            if (n[0] >= MAX) return;
            Eps e = LigneEps.MAPPER.mapRow(rs, n[0]);
            Row l = f.createRow(++n[0]);
            l.createCell(0).setCellValue(e.eps());
            l.createCell(1).setCellValue(e.type());
            l.createCell(2).setCellValue(String.join(", ", e.periodes()));
            source(l, 3, s, e.kStatut(), e.kTotal(), e.kPeriodes());
            source(l, 5, s, e.gStatut(), e.gTotal(), e.gPeriodes());
            source(l, 7, s, e.sStatut(), e.sTotal(), e.sPeriodes());
            montant(l.createCell(9), s, e.valeur());
            l.createCell(10).setCellValue(e.detail());
        });
        f.setAutoFilter(new CellRangeAddress(0, Math.max(n[0], 1), 0, TITRES.length - 1));
        return n[0];
    }

    private static void source(Row l, int col, Styles s, String statut, BigDecimal total, String[] periodes) {
        Cell c = l.createCell(col);
        switch (statut) {
            case "MANQUANT" -> {
                c.setCellValue("MANQUANT");
                c.setCellStyle(s.rouge);
            }
            case "SANS_FICHIER" -> {
                c.setCellValue("pas de fichier");
                c.setCellStyle(s.gris);
            }
            case "AUTRE_TYPE" -> {
                c.setCellValue("autre type");
                c.setCellStyle(s.gris);
            }
            default -> montant(c, s, total);
        }
        l.createCell(col + 1).setCellValue(String.join(", ", periodes));
    }

    private static void montant(Cell c, Styles s, BigDecimal v) {
        if (v == null) return;
        c.setCellValue(v.doubleValue());
        c.setCellStyle(s.montant);
    }

    private static void resumer(SXSSFSheet f, Styles s, Map<Categorie, Integer> comptes, Filtre filtre) {
        f.setColumnWidth(0, 28 * 256);
        f.setColumnWidth(1, 12 * 256);
        f.setColumnWidth(2, 110 * 256);
        int n = 0;
        Row t = f.createRow(n++);
        String[] titres = {"Anomalie", "Lignes", "Ce que ça veut dire"};
        for (int i = 0; i < titres.length; i++) {
            Cell c = t.createCell(i);
            c.setCellValue(titres[i]);
            c.setCellStyle(s.titre);
        }
        for (var e : comptes.entrySet()) {
            Row l = f.createRow(n++);
            l.createCell(0).setCellValue(e.getKey().libelle);
            l.createCell(1).setCellValue(e.getValue());
            l.createCell(2).setCellValue(e.getKey().explication);
        }
        n++;
        List<String> filtres = new ArrayList<>();
        if (filtre.type() != null) filtres.add("type " + filtre.type());
        if (filtre.periode() != null) filtres.add("période " + filtre.periode());
        if (filtre.source() != null) filtres.add("source " + filtre.source());
        if (Boolean.TRUE.equals(filtre.avecMontant())) filtres.add("sans les lignes à 0 €");
        if (filtre.montantMin() != null) filtres.add("montant d'au moins " + filtre.montantMin() + " €");
        if (filtre.q() != null && !filtre.q().isBlank()) filtres.add("recherche « " + filtre.q() + " »");
        f.createRow(n).createCell(0).setCellValue(filtres.isEmpty() ? "Aucun filtre" : "Filtres : " + String.join(", ", filtres));
    }

    private static Styles styles(Workbook wb) {
        Font gras = wb.createFont();
        gras.setBold(true);
        CellStyle titre = wb.createCellStyle();
        titre.setFont(gras);
        titre.setBorderBottom(BorderStyle.THIN);

        CellStyle montant = wb.createCellStyle();
        montant.setDataFormat(wb.createDataFormat().getFormat("#,##0.00\\ \"€\""));

        Font r = wb.createFont();
        r.setBold(true);
        r.setColor(IndexedColors.RED.getIndex());
        CellStyle rouge = wb.createCellStyle();
        rouge.setFont(r);

        Font g = wb.createFont();
        g.setColor(IndexedColors.GREY_50_PERCENT.getIndex());
        CellStyle gris = wb.createCellStyle();
        gris.setFont(g);
        return new Styles(titre, montant, rouge, gris);
    }
}
