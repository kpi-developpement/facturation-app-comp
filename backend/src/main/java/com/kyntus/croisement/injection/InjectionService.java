package com.kyntus.croisement.injection;

import com.kyntus.croisement.config.AppProps;
import com.kyntus.croisement.config.Erreurs.Refus;
import com.kyntus.croisement.croisement.CroisementService;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.FileSystemUtils;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;
import java.util.zip.ZipEntry;
import java.util.zip.ZipException;
import java.util.zip.ZipFile;

/**
 * Vie d'une injection : ENVOI → LECTURE → A_VALIDER → CROISEMENT → VALIDEE.
 * Rien ne touche aux données actives avant la validation.
 */
@Service
public class InjectionService {
    private static final Logger log = LoggerFactory.getLogger(InjectionService.class);

    private final JdbcClient db;
    private final TransactionTemplate tx;
    private final AppProps props;
    private final LectureFichier lecture;
    private final CroisementService croisement;
    private final ExecutorService lecteurs;
    private final ExecutorService chef = Executors.newSingleThreadExecutor();

    public InjectionService(JdbcClient db, TransactionTemplate tx, AppProps props, LectureFichier lecture, CroisementService croisement) {
        this.db = db;
        this.tx = tx;
        this.props = props;
        this.lecture = lecture;
        this.croisement = croisement;
        this.lecteurs = Executors.newFixedThreadPool(Math.max(1, props.lecteurs()));
    }

    /** Un arrêt en pleine lecture laisse une injection à moitié faite : on la marque, les données actives n'ont pas bougé. */
    @PostConstruct
    void reprendre() throws IOException {
        db.sql("update injection set statut = 'ERREUR', message = 'Le serveur s''est arrêté pendant le travail. Relance l''injection.' "
                + "where statut in ('ENVOI', 'LECTURE', 'CROISEMENT')").update();
        Files.createDirectories(props.depot());
        try (var s = Files.list(props.depot())) {
            for (Path p : s.filter(p -> p.getFileName().toString().startsWith("injection-")).toList()) FileSystemUtils.deleteRecursively(p);
        }
    }

    @PreDestroy
    void arreter() {
        lecteurs.shutdownNow();
        chef.shutdownNow();
    }

    public long creer() {
        String enCours = db.sql("select statut from injection where statut in ('LECTURE', 'CROISEMENT') limit 1")
                .query(String.class).optional().orElse(null);
        if (enCours != null) throw new Refus(HttpStatus.CONFLICT, "Une injection est déjà en cours. Attends qu'elle finisse.");
        for (Long id : db.sql("select id from injection where statut in ('ENVOI', 'A_VALIDER', 'ERREUR')").query(Long.class).list()) supprimer(id);
        return db.sql("insert into injection(statut) values ('ENVOI') returning id").query(Long.class).single();
    }

    public void recevoir(long injectionId, String chemin, InputStream corps) throws IOException {
        exiger(injectionId, "ENVOI");
        String propre = chemin.replace('\\', '/').replaceAll("^/+", "");
        if (inutile(propre)) return;
        ranger(injectionId, propre, corps, Long.MAX_VALUE);
    }

    private long ranger(long injectionId, String chemin, InputStream corps, long max) throws IOException {
        Files.createDirectories(dossier(injectionId));
        Path tmp = Files.createTempFile(dossier(injectionId), "recu", ".tmp");
        long taille = 0;
        String sha;
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (DigestInputStream in = new DigestInputStream(corps, md); OutputStream out = Files.newOutputStream(tmp)) {
                byte[] b = new byte[128 * 1024];
                for (int n; (n = in.read(b)) > 0; ) {
                    taille += n;
                    if (taille > max) throw new IOException("Le ZIP dépasse " + props.zipMaxGo() + " Go une fois décompressé");
                    out.write(b, 0, n);
                }
            }
            sha = HexFormat.of().formatHex(md.digest());
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        } catch (IOException e) {
            Files.deleteIfExists(tmp);
            throw e;
        }
        long id = db.sql("insert into fichier(injection_id, chemin, taille, sha256, statut) values (?, ?, ?, ?, 'RECU') returning id")
                .params(injectionId, chemin, taille, sha).query(Long.class).single();
        Files.move(tmp, disque(injectionId, id));
        return taille;
    }

    public void lancerLecture(long injectionId) {
        exiger(injectionId, "ENVOI");
        if (db.sql("select count(*) from fichier where injection_id = ?").param(injectionId).query(Long.class).single() == 0) {
            throw new Refus(HttpStatus.BAD_REQUEST, "Aucun fichier Excel, CSV ou ZIP dans ce que tu as envoyé.");
        }
        statut(injectionId, "LECTURE", null);
        chef.submit(() -> {
            try {
                ouvrirZips(injectionId);
                lireTout(injectionId);
                statut(injectionId, "A_VALIDER", null);
            } catch (Exception e) {
                log.error("Injection {} arrêtée", injectionId, e);
                statut(injectionId, "ERREUR", e.getMessage());
            } finally {
                nettoyer(injectionId);
            }
        });
    }

    private record Recu(long id, String chemin, String sha256) {}

    private List<Recu> recus(long injectionId) {
        return db.sql("select id, chemin, sha256 from fichier where injection_id = ? and statut = 'RECU' order by chemin")
                .param(injectionId).query(Recu.class).list();
    }

    private void ouvrirZips(long injectionId) throws IOException {
        long reste = props.zipMaxGo() * 1024L * 1024 * 1024;
        for (Recu f : recus(injectionId)) {
            if (!f.chemin.toLowerCase().endsWith(".zip")) continue;
            Path zip = disque(injectionId, f.id);
            try (ZipFile z = ouvrirZip(zip)) {
                for (ZipEntry e : Collections.list(z.entries())) {
                    if (e.isDirectory() || inutile(e.getName().replace('\\', '/'))) continue;
                    try (InputStream in = z.getInputStream(e)) {
                        reste -= ranger(injectionId, e.getName().replace('\\', '/'), in, reste);
                    }
                }
            } catch (ZipException e) {
                throw new IOException("Le ZIP « " + f.chemin + " » est abîmé ou incomplet", e);
            }
            db.sql("delete from fichier where id = ?").param(f.id).update();
            Files.deleteIfExists(zip);
        }
    }

    /** Windows écrit les accents en UTF-8 ou en CP850 selon l'outil qui a fait le ZIP. */
    private static ZipFile ouvrirZip(Path zip) throws IOException {
        try {
            ZipFile z = new ZipFile(zip.toFile(), StandardCharsets.UTF_8);
            try {
                Collections.list(z.entries());
                return z;
            } catch (IllegalArgumentException e) {
                z.close();
            }
        } catch (ZipException e) {
            if (e.getMessage() == null || !e.getMessage().contains("bad entry name")) throw e;
        }
        return new ZipFile(zip.toFile(), Charset.forName("IBM850"));
    }

    private void lireTout(long injectionId) throws Exception {
        Map<String, String> vus = new HashMap<>();
        List<Future<?>> taches = new ArrayList<>();
        for (Recu f : recus(injectionId)) {
            String nom = f.chemin.toLowerCase();
            String deja = vus.putIfAbsent(f.sha256, f.chemin);
            if (deja != null) {
                marquer(f.id, "IDENTIQUE", "Exactement le même contenu que « " + deja + " » : lu une seule fois");
            } else if (nom.endsWith(".xlsx") || nom.endsWith(".xlsm") || nom.endsWith(".csv")) {
                taches.add(lecteurs.submit(() -> lecture.lire(f.id, f.chemin, disque(injectionId, f.id))));
            } else if (nom.endsWith(".xls") || nom.endsWith(".xlsb")) {
                marquer(f.id, "NON_COMPRIS", "Ancien format Excel : enregistre-le en .xlsx");
            } else {
                marquer(f.id, "NON_COMPRIS", "Ni Excel ni CSV");
            }
        }
        for (Future<?> t : taches) t.get();
        db.sql("analyze ligne").update();
    }

    public void valider(long injectionId) {
        exiger(injectionId, "A_VALIDER");
        List<String> incompletes = db.sql("""
                        select fi.chemin || ' / ' || f.nom from feuille f join fichier fi on fi.id = f.fichier_id
                        where fi.injection_id = ? and f.role = 'CROISEE' and not f.ignoree and (f.periode is null or f.type is null)""")
                .param(injectionId).query(String.class).list();
        if (!incompletes.isEmpty()) {
            throw new Refus(HttpStatus.CONFLICT, "Choisis la période et le type, ou ignore la feuille : " + String.join(" ; ", incompletes));
        }
        long utiles = db.sql("""
                        select count(*) from feuille f join fichier fi on fi.id = f.fichier_id
                        where fi.injection_id = ? and f.role = 'CROISEE' and not f.ignoree""")
                .param(injectionId).query(Long.class).single();
        if (utiles == 0) throw new Refus(HttpStatus.CONFLICT, "Aucune feuille à injecter.");

        statut(injectionId, "CROISEMENT", null);
        chef.submit(() -> {
            try {
                tx.executeWithoutResult(t -> {
                    // Une période réinjectée remplace l'ancienne : réinjecter le même dossier ne double rien.
                    db.sql("""
                                    delete from feuille a using feuille n, fichier fi
                                    where a.active and fi.id = n.fichier_id and fi.injection_id = ?
                                      and n.role = 'CROISEE' and not n.ignoree
                                      and a.source = n.source and a.type = n.type and a.periode = n.periode""")
                            .param(injectionId).update();
                    db.sql("""
                                    delete from ligne l using feuille f, fichier fi
                                    where l.feuille_id = f.id and f.fichier_id = fi.id and fi.injection_id = ? and f.ignoree""")
                            .param(injectionId).update();
                    db.sql("""
                                    update feuille f set active = true from fichier fi
                                    where fi.id = f.fichier_id and fi.injection_id = ? and f.role = 'CROISEE' and not f.ignoree""")
                            .param(injectionId).update();
                    croisement.recalculer();
                    db.sql("update injection set statut = 'VALIDEE', valide_le = now(), message = null where id = ?").param(injectionId).update();
                });
            } catch (Exception e) {
                log.error("Croisement impossible pour l'injection {}", injectionId, e);
                statut(injectionId, "A_VALIDER", "Le croisement a échoué, rien n'a été changé. Le détail est dans le log du backend.");
            }
        });
    }

    public void supprimer(long injectionId) {
        String s = etat(injectionId);
        if (s.equals("LECTURE") || s.equals("CROISEMENT")) throw new Refus(HttpStatus.CONFLICT, "Attends la fin du travail en cours.");
        if (s.equals("VALIDEE")) throw new Refus(HttpStatus.CONFLICT, "Cette injection est validée. Retire ses feuilles depuis la page Fichiers.");
        db.sql("delete from injection where id = ?").param(injectionId).update();
        nettoyer(injectionId);
    }

    public void corrigerFeuille(long feuilleId, String periode, String type, Boolean ignoree) {
        if (periode != null && !periode.matches("20\\d\\d-M(0[1-9]|1[0-2])")) throw new Refus(HttpStatus.BAD_REQUEST, "La période s'écrit 2026-M01.");
        if (type != null && !type.equals("RACC") && !type.equals("SAV")) throw new Refus(HttpStatus.BAD_REQUEST, "Le type est RACC ou SAV.");
        int n = db.sql("""
                        update feuille f set periode = coalesce(?, f.periode), type = coalesce(?, f.type), ignoree = coalesce(?, f.ignoree)
                        from fichier fi join injection i on i.id = fi.injection_id
                        where fi.id = f.fichier_id and f.id = ? and i.statut = 'A_VALIDER' and f.role = 'CROISEE'""")
                .params(Arrays.asList(periode, type, ignoree, feuilleId)).update();
        if (n == 0) throw new Refus(HttpStatus.CONFLICT, "Cette feuille ne peut plus être modifiée : son injection est déjà validée.");
    }

    public void retirerFeuille(long feuilleId) {
        libre();
        tx.executeWithoutResult(t -> {
            if (db.sql("delete from feuille where id = ? and active").param(feuilleId).update() == 0) {
                throw new Refus(HttpStatus.NOT_FOUND, "Cette feuille n'est plus dans la base.");
            }
            croisement.recalculer();
        });
    }

    public void toutVider() {
        libre();
        tx.executeWithoutResult(t -> {
            db.sql("truncate injection, fichier, feuille, ligne, rejet, croisement, anomalie restart identity").update();
            db.sql("refresh materialized view intervention").update();
        });
    }

    private void libre() {
        if (db.sql("select count(*) from injection where statut in ('LECTURE', 'CROISEMENT')").query(Long.class).single() > 0) {
            throw new Refus(HttpStatus.CONFLICT, "Une injection est en cours. Attends qu'elle finisse.");
        }
    }

    /** Fichiers que Windows, macOS ou Excel ajoutent tout seuls. */
    private static boolean inutile(String chemin) {
        String nom = chemin.substring(chemin.lastIndexOf('/') + 1);
        return nom.isBlank() || nom.startsWith("~$") || nom.startsWith(".") || chemin.contains("__MACOSX/")
                || nom.equalsIgnoreCase("Thumbs.db") || nom.equalsIgnoreCase("desktop.ini");
    }

    private String etat(long id) {
        return db.sql("select statut from injection where id = ?").param(id).query(String.class).optional()
                .orElseThrow(() -> new Refus(HttpStatus.NOT_FOUND, "Cette injection n'existe plus."));
    }

    private void exiger(long id, String attendu) {
        if (!etat(id).equals(attendu)) throw new Refus(HttpStatus.CONFLICT, "Cette étape est déjà passée. Recharge la page.");
    }

    private void statut(long id, String statut, String message) {
        db.sql("update injection set statut = ?, message = ? where id = ?").params(statut, message, id).update();
    }

    private void marquer(long fichierId, String statut, String message) {
        db.sql("update fichier set statut = ?, message = ? where id = ?").params(statut, message, fichierId).update();
    }

    private Path dossier(long injectionId) {
        return props.depot().resolve("injection-" + injectionId);
    }

    private Path disque(long injectionId, long fichierId) {
        return dossier(injectionId).resolve(String.valueOf(fichierId));
    }

    private void nettoyer(long injectionId) {
        try {
            FileSystemUtils.deleteRecursively(dossier(injectionId));
        } catch (IOException e) {
            log.warn("Dossier temporaire non supprimé : {}", dossier(injectionId), e);
        }
    }
}
