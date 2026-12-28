package com.kyntus.croisement.lecture;

/** niveau : INFO (à savoir), ATTENTION (à vérifier), BLOQUANT (empêche la validation). */
public record Alerte(String niveau, String texte) {
    public static Alerte info(String t) { return new Alerte("INFO", t); }
    public static Alerte attention(String t) { return new Alerte("ATTENTION", t); }
}
