package com.kyntus.croisement.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Map;

/** Toutes les erreurs prévues sortent en {"message": "..."}, affichable tel quel. */
@RestControllerAdvice
public class Erreurs {
    private static final Logger log = LoggerFactory.getLogger(Erreurs.class);

    public static class Refus extends RuntimeException {
        final HttpStatus statut;

        public Refus(HttpStatus statut, String message) {
            super(message);
            this.statut = statut;
        }
    }

    @ExceptionHandler(Refus.class)
    ResponseEntity<Map<String, String>> refus(Refus e) {
        return ResponseEntity.status(e.statut).body(Map.of("message", e.getMessage()));
    }

    @ExceptionHandler(org.springframework.dao.DataAccessException.class)
    ResponseEntity<Map<String, String>> base(Exception e) {
        log.error("Erreur base de données", e);
        return ResponseEntity.internalServerError()
                .body(Map.of("message", "La base de données a refusé l'opération. Le détail est dans le log du backend."));
    }
}
