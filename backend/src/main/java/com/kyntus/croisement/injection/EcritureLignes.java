package com.kyntus.croisement.injection;

import org.postgresql.PGConnection;
import org.postgresql.copy.CopyIn;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;

/**
 * Écrit les lignes avec COPY, dix à vingt fois plus rapide que des INSERT.
 * À fermer par terminer() ou abandonner().
 */
final class EcritureLignes {
    private static final int TAMPON = 256 * 1024;

    private final CopyIn copie;
    private final StringBuilder sb = new StringBuilder(TAMPON + 8192);
    private boolean premier = true;

    EcritureLignes(Connection c) throws SQLException {
        copie = c.unwrap(PGConnection.class).getCopyAPI().copyIn(
                "copy ligne(feuille_id,num,eps,date_rdv,total,total_final,total_gringotts,etat,remarque,donnees) from stdin");
    }

    EcritureLignes champ(Object v) {
        if (!premier) sb.append('\t');
        premier = false;
        if (v == null) {
            sb.append("\\N");
            return this;
        }
        String s = v.toString();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            switch (ch) {
                case '\\' -> sb.append("\\\\");
                case '\t' -> sb.append("\\t");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case 0 -> { }
                default -> sb.append(ch);
            }
        }
        return this;
    }

    void finLigne() throws SQLException {
        sb.append('\n');
        premier = true;
        if (sb.length() > TAMPON) vider();
    }

    private void vider() throws SQLException {
        byte[] b = sb.toString().getBytes(StandardCharsets.UTF_8);
        copie.writeToCopy(b, 0, b.length);
        sb.setLength(0);
    }

    void terminer() throws SQLException {
        vider();
        copie.endCopy();
    }

    void abandonner() {
        try {
            if (copie.isActive()) copie.cancelCopy();
        } catch (SQLException ignore) {
            // la connexion est déjà perdue
        }
    }
}
