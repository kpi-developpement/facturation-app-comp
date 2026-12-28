package com.kyntus.croisement.lecture;

import org.apache.poi.openxml4j.exceptions.OpenXML4JException;
import org.apache.poi.openxml4j.opc.OPCPackage;
import org.apache.poi.openxml4j.opc.PackageAccess;
import org.apache.poi.openxml4j.opc.PackagePart;
import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.xssf.eventusermodel.ReadOnlySharedStringsTable;
import org.apache.poi.xssf.eventusermodel.XSSFReader;
import org.apache.poi.xssf.model.StylesTable;
import org.apache.poi.xssf.usermodel.XSSFCellStyle;
import org.xml.sax.SAXException;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.file.Path;
import java.util.*;
import java.util.function.Predicate;

/**
 * Lecture .xlsx en flux : POI ouvre le paquet, les textes partagés et les styles,
 * et on parcourt le XML de la feuille ligne par ligne. La mémoire ne dépend pas du nombre de lignes.
 */
public class LecteurXlsx implements Lecteur {
    static {
        // Des feuilles pleines de cellules vides se compriment à plus de 100 pour 1.
        ZipSecureFile.setMinInflateRatio(0.0005);
    }

    private static final XMLInputFactory XML = XMLInputFactory.newDefaultFactory();

    static {
        XML.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        XML.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
    }

    private final OPCPackage paquet;
    private final Map<String, PackagePart> parties = new LinkedHashMap<>();
    private final StylesTable styles;
    private final boolean depuis1904;
    private final Map<Integer, Boolean> styleDate = new HashMap<>();
    private ReadOnlySharedStringsTable textes;

    public LecteurXlsx(Path fichier) throws IOException {
        OPCPackage p = null;
        try {
            p = OPCPackage.open(fichier.toFile(), PackageAccess.READ);
            XSSFReader reader = new XSSFReader(p);
            XSSFReader.SheetIterator it = (XSSFReader.SheetIterator) reader.getSheetsData();
            while (it.hasNext()) {
                try (InputStream ignore = it.next()) {
                    parties.put(it.getSheetName(), it.getSheetPart());
                }
            }
            this.styles = reader.getStylesTable();
            this.depuis1904 = depuis1904(reader);
            this.paquet = p;
        } catch (OpenXML4JException | RuntimeException e) {
            if (p != null) p.revert();
            throw new IOException("Ce fichier ne s'ouvre pas comme un .xlsx (protégé par mot de passe, ancien format ou abîmé)", e);
        }
    }

    private static boolean depuis1904(XSSFReader reader) throws IOException, OpenXML4JException {
        try (InputStream in = reader.getWorkbookData()) {
            XMLStreamReader x = XML.createXMLStreamReader(in);
            while (x.hasNext()) {
                if (x.next() == XMLStreamConstants.START_ELEMENT && x.getLocalName().equals("workbookPr")) {
                    String v = x.getAttributeValue(null, "date1904");
                    return "1".equals(v) || "true".equals(v);
                }
            }
            return false;
        } catch (XMLStreamException e) {
            return false;
        }
    }

    @Override
    public List<String> feuilles() {
        return List.copyOf(parties.keySet());
    }

    @Override
    public void lire(String feuille, Predicate<LigneBrute> visiteur) throws IOException {
        if (textes == null) {
            try {
                textes = new ReadOnlySharedStringsTable(paquet, false);
            } catch (SAXException e) {
                throw new IOException("Textes du classeur illisibles", e);
            }
        }
        try (InputStream in = parties.get(feuille).getInputStream()) {
            XMLStreamReader x = XML.createXMLStreamReader(in);
            int num = 0;
            while (x.hasNext()) {
                if (x.next() != XMLStreamConstants.START_ELEMENT || !x.getLocalName().equals("row")) continue;
                String r = x.getAttributeValue(null, "r");
                num = r != null ? Integer.parseInt(r) : num + 1;
                List<Object> cellules = ligne(x);
                if (cellules != null && !visiteur.test(new LigneBrute(num, cellules))) return;
            }
        } catch (XMLStreamException e) {
            throw new IOException("Feuille « " + feuille + " » illisible", e);
        }
    }

    /** Retourne null si la ligne n'a aucune valeur. */
    private List<Object> ligne(XMLStreamReader x) throws XMLStreamException {
        List<Object> cellules = null;
        int col = -1;
        while (x.hasNext()) {
            int ev = x.next();
            if (ev == XMLStreamConstants.END_ELEMENT && x.getLocalName().equals("row")) return cellules;
            if (ev != XMLStreamConstants.START_ELEMENT || !x.getLocalName().equals("c")) continue;
            String ref = x.getAttributeValue(null, "r");
            col = ref != null ? colonne(ref) : col + 1;
            Object v = cellule(x);
            if (v == null) continue;
            if (cellules == null) cellules = new ArrayList<>(48);
            while (cellules.size() <= col) cellules.add(null);
            cellules.set(col, v);
        }
        return cellules;
    }

    private Object cellule(XMLStreamReader x) throws XMLStreamException {
        String type = x.getAttributeValue(null, "t");
        String style = x.getAttributeValue(null, "s");
        String brut = null;
        StringBuilder integre = null;
        int phonetique = 0;
        while (x.hasNext()) {
            int ev = x.next();
            if (ev == XMLStreamConstants.START_ELEMENT) {
                switch (x.getLocalName()) {
                    case "v" -> brut = x.getElementText();
                    case "rPh" -> phonetique++;
                    case "t" -> {
                        String t = x.getElementText();
                        if (phonetique == 0) {
                            if (integre == null) integre = new StringBuilder();
                            integre.append(t);
                        }
                    }
                    default -> { }
                }
            } else if (ev == XMLStreamConstants.END_ELEMENT) {
                if (x.getLocalName().equals("rPh")) phonetique--;
                if (x.getLocalName().equals("c")) break;
            }
        }
        if (integre != null) return nonVide(integre.toString());
        if (brut == null || brut.isEmpty()) return null;
        if (type == null) type = "n";
        return switch (type) {
            case "s" -> nonVide(textes.getItemAt(Integer.parseInt(brut)).getString());
            case "str", "e", "inlineStr" -> nonVide(brut);
            case "b" -> brut.equals("1") || brut.equals("true");
            case "d" -> brut;
            default -> nombre(brut, style);
        };
    }

    private Object nombre(String brut, String style) {
        BigDecimal n;
        try {
            n = new BigDecimal(brut);
        } catch (NumberFormatException e) {
            return brut;
        }
        if (style != null && styleDate.computeIfAbsent(Integer.valueOf(style), this::estDate)) {
            double d = n.doubleValue();
            // En dessous de 1 c'est une heure seule (durées TVC), pas une date.
            if (d >= 1 && DateUtil.isValidExcelDate(d)) return DateUtil.getLocalDateTime(d, depuis1904).toLocalDate();
        }
        // Excel stocke 92.46 en 92.459999999999994 : 15 chiffres significatifs, comme à l'écran.
        return n.precision() > 15 ? n.round(new java.math.MathContext(15)).stripTrailingZeros() : n;
    }

    private boolean estDate(int style) {
        if (style >= styles.getNumCellStyles()) return false;
        XSSFCellStyle s = styles.getStyleAt(style);
        return s != null && DateUtil.isADateFormat(s.getDataFormat(), s.getDataFormatString());
    }

    private static String nonVide(String s) {
        return s.isBlank() ? null : s;
    }

    static int colonne(String ref) {
        int c = 0;
        for (int i = 0; i < ref.length(); i++) {
            char ch = ref.charAt(i);
            if (ch < 'A' || ch > 'Z') break;
            c = c * 26 + ch - 'A' + 1;
        }
        return c - 1;
    }

    @Override
    public void close() {
        paquet.revert(); // ouvert en lecture seule : rien à enregistrer
    }
}
