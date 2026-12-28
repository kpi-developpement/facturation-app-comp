package com.kyntus.croisement.injection;

import com.kyntus.croisement.config.Erreurs.Refus;
import com.fasterxml.jackson.annotation.JsonRawValue;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
class InjectionController {
    private final InjectionService service;
    private final JdbcClient db;

    InjectionController(InjectionService service, JdbcClient db) {
        this.service = service;
        this.db = db;
    }

    public record Injection(long id, String statut, String message, OffsetDateTime creeLe, OffsetDateTime valideLe) {}

    public record Fichier(long id, String chemin, long taille, String statut, String message) {}

    public record Feuille(long id, long fichierId, String chemin, String nom, String role, String source, String type,
                          String periode, String periodeLue, String moisRdv, Integer partRdv, boolean ignoree,
                          int nbLignes, int nbRejets, int nbSansMontant, BigDecimal total,
                          @JsonRawValue String colonnesNouvelles, @JsonRawValue String colonnesAbsentes,
                          @JsonRawValue String alertes, Integer remplace) {}

    public record Detail(Injection injection, List<Fichier> fichiers, List<Feuille> feuilles) {}

    private static final String FEUILLES = """
            select f.id, f.fichier_id, fi.chemin, f.nom, f.role, f.source, f.type, f.periode, f.periode_lue, f.mois_rdv, f.part_rdv,
                   f.ignoree, f.nb_lignes, f.nb_rejets, f.nb_sans_montant, f.total,
                   f.colonnes_nouvelles::text, f.colonnes_absentes::text, f.alertes::text,
                   (select sum(a.nb_lignes)::int from feuille a
                     where a.active and a.id <> f.id and a.source = f.source and a.type = f.type and a.periode = f.periode) as remplace
            from feuille f join fichier fi on fi.id = f.fichier_id
            """;

    @PostMapping("/injections")
    Map<String, Long> creer() {
        return Map.of("id", service.creer());
    }

    /** Corps brut : un fichier par requête, son chemin dans le dossier en paramètre. */
    @PutMapping("/injections/{id}/fichiers")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void recevoir(@PathVariable long id, @RequestParam String chemin, InputStream corps) throws IOException {
        service.recevoir(id, chemin, corps);
    }

    @PostMapping("/injections/{id}/lecture")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void lire(@PathVariable long id) {
        service.lancerLecture(id);
    }

    /** L'injection en cours ou en attente de validation, pour la retrouver après un rechargement de page. */
    @GetMapping("/injections/courante")
    Map<String, Object> courante() {
        Long id = db.sql("select id from injection where statut in ('LECTURE', 'A_VALIDER', 'CROISEMENT', 'ERREUR') order by id desc limit 1")
                .query(Long.class).optional().orElse(null);
        return id == null ? Map.of() : Map.of("id", id);
    }

    @GetMapping("/injections/{id}")
    Detail detail(@PathVariable long id) {
        Injection i = db.sql("select id, statut, message, cree_le, valide_le from injection where id = ?")
                .param(id).query(Injection.class).optional()
                .orElseThrow(() -> new Refus(HttpStatus.NOT_FOUND, "Cette injection n'existe plus."));
        List<Fichier> fichiers = db.sql("select id, chemin, taille, statut, message from fichier where injection_id = ? order by chemin")
                .param(id).query(Fichier.class).list();
        List<Feuille> feuilles = db.sql(FEUILLES + " where fi.injection_id = ? order by fi.chemin, f.id")
                .param(id).query(Feuille.class).list();
        return new Detail(i, fichiers, feuilles);
    }

    @PostMapping("/injections/{id}/validation")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void valider(@PathVariable long id) {
        service.valider(id);
    }

    @DeleteMapping("/injections/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void annuler(@PathVariable long id) {
        service.supprimer(id);
    }

    record Correction(String periode, String type, Boolean ignoree) {}

    @PatchMapping("/feuilles/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void corriger(@PathVariable long id, @RequestBody Correction c) {
        service.corrigerFeuille(id, c.periode, c.type, c.ignoree);
    }

    /** Les feuilles qui comptent aujourd'hui dans le croisement. */
    @GetMapping("/feuilles")
    List<Feuille> actives() {
        return db.sql(FEUILLES + " where f.active order by f.source, f.type, f.periode, fi.chemin").query(Feuille.class).list();
    }

    record Rejet(int num, String valeur, String raison) {}

    @GetMapping("/feuilles/{id}/rejets")
    List<Rejet> rejets(@PathVariable long id) {
        return db.sql("select num, valeur, raison from rejet where feuille_id = ? order by num").param(id).query(Rejet.class).list();
    }

    @DeleteMapping("/feuilles/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void retirer(@PathVariable long id) {
        service.retirerFeuille(id);
    }

    @DeleteMapping("/donnees")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void vider() {
        service.toutVider();
    }
}
