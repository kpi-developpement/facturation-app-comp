package com.kyntus.croisement.consultation;

import com.kyntus.croisement.consultation.ExportExcel.Styles;
import com.kyntus.croisement.consultation.InterventionsController.Intervention;
import com.kyntus.croisement.consultation.InterventionsController.Mois;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.streaming.SXSSFSheet;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.io.IOException;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.util.List;

/** Ce que montre la page : la comparaison par mois, puis la liste, avec les mêmes filtres. */
@Component
class ExportInterventions {
    private static final String[] TITRES_MOIS = {"Période", "Technow", "Dans la Synthèse", "Perdues", "dont à 0 €", "Montant perdu",
            "Sans feuille de Synthèse", "Montant sans feuille de Synthèse"};
    private static final int[] LARGEURS_MOIS = {12, 11, 17, 11, 11, 16, 24, 32};
    private static final String[] TITRES = {"EPS", "Type", "Période", "Période selon", "Périodes Gringotts", "Montant Gringotts",
            "Périodes Technow", "Montant Technow"};
    private static final int[] LARGEURS = {17, 11, 12, 15, 26, 18, 26, 18};

    private final JdbcClient db;
    private final NamedParameterJdbcTemplate flux;
    private final TransactionTemplate tx;

    ExportInterventions(JdbcClient db, DataSource ds, TransactionTemplate tx) {
        JdbcTemplate parPaquets = new JdbcTemplate(ds);
        parPaquets.setFetchSize(2000);
        this.flux = new NamedParameterJdbcTemplate(parPaquets);
        this.db = db;
        this.tx = tx;
    }

    void ecrire(FiltreInterventions filtre, OutputStream out) throws IOException {
        try (SXSSFWorkbook wb = new SXSSFWorkbook(200)) {
            Styles s = ExportExcel.styles(wb);
            tx.executeWithoutResult(t -> {
                parMois(wb, s, InterventionsController.mois(db, filtre));
                liste(wb, s, filtre);
            });
            wb.write(out);
        }
    }

    private static void parMois(SXSSFWorkbook wb, Styles s, List<Mois> mois) {
        SXSSFSheet f = wb.createSheet("Par période");
        titres(f, s, TITRES_MOIS, LARGEURS_MOIS);
        int n = 1;
        for (Mois m : mois) {
            nombres(f.createRow(n++), s, m.periode(), m.technow(), m.dansSynthese(), m.perdues(), m.perduesZero(), m.montantPerdu(),
                    m.sansSynthese(), m.montantSansSynthese());
        }
        nombres(f.createRow(n), s, "Total", mois.stream().mapToInt(Mois::technow).sum(), mois.stream().mapToInt(Mois::dansSynthese).sum(),
                mois.stream().mapToInt(Mois::perdues).sum(), mois.stream().mapToInt(Mois::perduesZero).sum(),
                mois.stream().map(Mois::montantPerdu).reduce(BigDecimal.ZERO, BigDecimal::add),
                mois.stream().mapToInt(Mois::sansSynthese).sum(),
                mois.stream().map(Mois::montantSansSynthese).reduce(BigDecimal.ZERO, BigDecimal::add));
        f.getRow(n).getCell(0).setCellStyle(s.titre());
    }

    private static void nombres(Row l, Styles s, String periode, Object... valeurs) {
        l.createCell(0).setCellValue(periode);
        for (int i = 0; i < valeurs.length; i++) {
            Cell c = l.createCell(i + 1);
            if (valeurs[i] instanceof BigDecimal b) ExportExcel.montant(c, s, b);
            else c.setCellValue((Integer) valeurs[i]);
        }
    }

    private void liste(SXSSFWorkbook wb, Styles s, FiltreInterventions filtre) {
        SXSSFSheet f = wb.createSheet(filtre.statut().equals("PERDUE") ? "Interventions perdues" : "Sans feuille de Synthèse");
        titres(f, s, TITRES, LARGEURS);
        FiltreInterventions.Where w = filtre.liste();
        int[] n = {0};
        flux.query("select " + InterventionsController.COLONNES + " from intervention" + w.sql() + filtre.ordre(), w.params(), rs -> {
            if (n[0] >= ExportExcel.MAX) return;
            Intervention e = InterventionsController.MAPPER.mapRow(rs, n[0]);
            Row l = f.createRow(++n[0]);
            l.createCell(0).setCellValue(e.eps());
            l.createCell(1).setCellValue(String.join(", ", e.types()));
            l.createCell(2).setCellValue(e.periode());
            l.createCell(3).setCellValue(e.origine().equals("GRINGOTTS") ? "Gringotts" : "Technow");
            Cell g = l.createCell(4);
            if (e.gringotts().equals("TROUVE")) {
                g.setCellValue(String.join(", ", e.gPeriodes()));
            } else {
                g.setCellValue(e.gringotts().equals("ABSENT") ? "absent de Gringotts" : "pas de fichier Gringotts");
                g.setCellStyle(s.gris());
            }
            ExportExcel.montant(l.createCell(5), s, e.gTotal());
            l.createCell(6).setCellValue(String.join(", ", e.kPeriodes()));
            ExportExcel.montant(l.createCell(7), s, e.kTotal());
        });
        f.setAutoFilter(new CellRangeAddress(0, Math.max(n[0], 1), 0, TITRES.length - 1));
    }

    private static void titres(SXSSFSheet f, Styles s, String[] titres, int[] largeurs) {
        Row r = f.createRow(0);
        for (int i = 0; i < titres.length; i++) {
            Cell c = r.createCell(i);
            c.setCellValue(titres[i]);
            c.setCellStyle(s.titre());
            f.setColumnWidth(i, largeurs[i] * 256);
        }
        f.createFreezePane(1, 1);
    }
}
