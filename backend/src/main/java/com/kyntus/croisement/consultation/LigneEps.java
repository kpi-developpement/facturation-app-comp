package com.kyntus.croisement.consultation;

import com.kyntus.croisement.consultation.ConsultationController.Eps;
import org.springframework.jdbc.core.RowMapper;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;

/** Écrit à la main : le mapper automatique ne lit pas les text[] de PostgreSQL. */
final class LigneEps {
    static final RowMapper<Eps> MAPPER = (rs, i) -> new Eps(
            rs.getString("eps"), rs.getString("type"), liste(rs, "periodes"),
            rs.getString("k_statut"), rs.getInt("k_nb"), rs.getBigDecimal("k_total"), liste(rs, "k_periodes"),
            rs.getString("g_statut"), rs.getInt("g_nb"), rs.getBigDecimal("g_total"), liste(rs, "g_periodes"), rs.getBigDecimal("g_vu"),
            rs.getString("s_statut"), rs.getInt("s_nb"), rs.getBigDecimal("s_total"), liste(rs, "s_periodes"),
            liste(rs, "anomalies"), rs.getBigDecimal("valeur"), rs.getString("detail"));

    private LigneEps() {}

    private static String[] liste(ResultSet rs, String colonne) throws SQLException {
        Array a = rs.getArray(colonne);
        return a == null ? new String[0] : (String[]) a.getArray();
    }
}
