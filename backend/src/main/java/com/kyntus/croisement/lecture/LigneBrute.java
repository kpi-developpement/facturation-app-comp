package com.kyntus.croisement.lecture;

import java.util.List;

/**
 * Une ligne lue. Chaque cellule est null, String, BigDecimal, Boolean ou LocalDate.
 * Les erreurs Excel (#N/A, #REF!) arrivent en String.
 */
public record LigneBrute(int num, List<Object> cellules) {
    public Object get(Integer i) {
        return i == null || i >= cellules.size() ? null : cellules.get(i);
    }
}
