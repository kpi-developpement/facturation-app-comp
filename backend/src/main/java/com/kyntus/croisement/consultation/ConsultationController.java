package com.kyntus.croisement.consultation;

import com.fasterxml.jackson.annotation.JsonRawValue;
import com.kyntus.croisement.lecture.Texte;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.List;

@RestController
@RequestMapping("/api")
class ConsultationController {
    static final int PAGE = 100;
    static final String COLONNES = """
            c.eps, c.type, c.periodes, c.k_statut, c.k_nb, c.k_total, c.k_periodes, c.g_statut, c.g_nb, c.g_total, c.g_periodes, c.g_vu,
            c.s_statut, c.s_nb, c.s_total, c.s_periodes, c.anomalies, valeur, detail""";

    private final JdbcClient db;
    private final ExportExcel export;

    ConsultationController(JdbcClient db, ExportExcel export) {
        this.db = db;
        this.export = export;
    }

    // ---- Tableau de bord ----

    /** Une case de la planche : une source, un type, une période. */
    public record Case(String source, String type, String periode, int lignes, BigDecimal total) {}

    public record CaseAnomalies(String categorie, String source, String type, String periode, int nb) {}

    public record Bilan(String categorie, String libelle, String explication, int nb, int nbAvecMontant, BigDecimal montant) {}

    public record ManquantPar(String source, String type, int nb, BigDecimal montant) {}

    public record Tableau(int nbEps, int nbEpsPropres, OffsetDateTime dernier, List<Case> cases, List<CaseAnomalies> anomalies,
                          List<Bilan> bilans, List<ManquantPar> manquants) {}

    record Compte(String categorie, int nb, int avecMontant, BigDecimal montant) {}

    @GetMapping("/tableau")
    Tableau tableau() {
        List<Case> cases = db.sql("""
                select source, type, periode, sum(nb_lignes)::int as lignes, sum(total) as total
                from feuille where active group by source, type, periode order by periode""").query(Case.class).list();
        List<CaseAnomalies> anomalies = db.sql("""
                select case when categorie like 'DOUBLON%' then 'DOUBLON' else categorie end as categorie, source, type, p as periode,
                       count(distinct eps)::int as nb
                from anomalie, unnest(periodes) p where categorie in ('MANQUANT', 'DOUBLON_PERIODE', 'DOUBLON_FICHIER')
                group by 1, source, type, p""").query(CaseAnomalies.class).list();
        List<Compte> comptes = db.sql("""
                select categorie, count(distinct eps)::int as nb,
                       (count(distinct eps) filter (where montant <> 0))::int as avec_montant,
                       coalesce(sum(montant), 0) as montant
                from (select eps, type, categorie, max(montant) as montant from anomalie group by eps, type, categorie) a
                group by categorie""").query(Compte.class).list();
        List<Bilan> bilans = Arrays.stream(Categorie.values()).map(c -> {
            Compte k = comptes.stream().filter(x -> x.categorie.equals(c.name())).findFirst().orElse(new Compte(c.name(), 0, 0, BigDecimal.ZERO));
            return new Bilan(c.name(), c.libelle, c.explication, k.nb, k.avecMontant, k.montant);
        }).toList();
        List<ManquantPar> manquants = db.sql("""
                select source, type, count(*)::int as nb, coalesce(sum(montant), 0) as montant
                from anomalie where categorie = 'MANQUANT' group by source, type order by source, type""").query(ManquantPar.class).list();
        int nbEps = db.sql("select count(distinct eps)::int from croisement").query(Integer.class).single();
        int touches = db.sql("select count(distinct eps)::int from anomalie").query(Integer.class).single();
        OffsetDateTime dernier = db.sql("select valide_le from injection where statut = 'VALIDEE' order by valide_le desc limit 1")
                .query(OffsetDateTime.class).optional().orElse(null);
        return new Tableau(nbEps, nbEps - touches, dernier, cases, anomalies, bilans, manquants);
    }

    // ---- Liste des EPS ----

    public record Eps(String eps, String type, String[] periodes, String kStatut, int kNb, BigDecimal kTotal, String[] kPeriodes,
                      String gStatut, int gNb, BigDecimal gTotal, String[] gPeriodes, BigDecimal gVu,
                      String sStatut, int sNb, BigDecimal sTotal, String[] sPeriodes, String[] anomalies,
                      BigDecimal valeur, String detail) {}

    /** total = lignes du tableau ; nbEps = EPS distincts (un EPS en RACC et en SAV fait deux lignes). */
    record Page(long total, long nbEps, BigDecimal montant, List<Eps> lignes) {}

    record Somme(long total, long nbEps, BigDecimal montant) {}

    @GetMapping("/eps")
    Page liste(@ModelAttribute Filtre filtre, @RequestParam(defaultValue = "0") int page) {
        Somme s = null;
        if (page == 0) {
            Filtre.Requete n = filtre.requete("count(*) as total, count(distinct c.eps) as nb_eps, coalesce(sum(valeur), 0) as montant", false);
            s = db.sql(n.sql()).params(n.params()).query(Somme.class).single();
        }
        Filtre.Requete r = filtre.requete(COLONNES, true);
        List<Eps> lignes = db.sql(r.sql() + " limit " + PAGE + " offset " + (long) Math.max(0, page) * PAGE)
                .params(r.params()).query(LigneEps.MAPPER).list();
        return new Page(s == null ? -1 : s.total, s == null ? -1 : s.nbEps, s == null ? null : s.montant, lignes);
    }

    /** Une liste collée peut être trop longue pour une URL : même recherche, en POST. */
    @PostMapping("/eps")
    Page listePost(@RequestBody Filtre filtre, @RequestParam(defaultValue = "0") int page) {
        return liste(filtre, page);
    }

    // ---- Un EPS dans toutes les sources ----

    public record Ligne(String source, String type, String periode, String chemin, String feuille, int num, LocalDate dateRdv,
                        BigDecimal total, BigDecimal totalFinal, BigDecimal totalGringotts, String etat, String remarque,
                        @JsonRawValue String donnees) {}

    public record Anomalie(String type, String categorie, String source, BigDecimal montant, String detail) {}

    record Fiche(String eps, List<Eps> croisement, List<Ligne> lignes, List<Anomalie> anomalies) {}

    @GetMapping("/eps/{numero}")
    Fiche fiche(@PathVariable String numero) {
        String eps = Texte.eps(numero);
        List<Eps> croisement = db.sql("select " + COLONNES + " from (select x.*, enjeu as valeur, null::text as detail from croisement x) c where c.eps = :eps order by c.type")
                .param("eps", eps).query(LigneEps.MAPPER).list();
        List<Ligne> lignes = db.sql("""
                        select f.source, f.type, f.periode, fi.chemin, f.nom as feuille, l.num, l.date_rdv, l.total, l.total_final,
                               l.total_gringotts, l.etat, l.remarque, l.donnees::text as donnees
                        from ligne l join feuille f on f.id = l.feuille_id join fichier fi on fi.id = f.fichier_id
                        where l.eps = :eps and f.active order by f.periode, f.source, l.num""")
                .param("eps", eps).query(Ligne.class).list();
        List<Anomalie> anomalies = db.sql("select type, categorie, source, montant, detail from anomalie where eps = :eps order by id")
                .param("eps", eps).query(Anomalie.class).list();
        return new Fiche(eps == null ? numero : eps, croisement, lignes, anomalies);
    }

    // ---- Écarts qui reviennent souvent ----

    public record EcartFrequent(String paire, BigDecimal ecart, int nb) {}

    /** Le même écart sur des centaines d'EPS est une règle de prix, pas des centaines d'erreurs. */
    @GetMapping("/ecarts/frequents")
    List<EcartFrequent> frequents(@RequestParam(required = false) String type, @RequestParam(required = false) String periode) {
        return db.sql("""
                        select paire, ecart, nb from (
                          select paire, ecart, count(*)::int as nb, row_number() over (partition by paire order by count(*) desc, abs(ecart) desc) as rang
                          from (
                            select 'KYNTUS_SYNTHESE' as paire, k_total - s_total as ecart, type, periodes from croisement
                            union all select 'KYNTUS_GRINGOTTS', k_total - g_total, type, periodes from croisement
                            union all select 'GRINGOTTS_SYNTHESE', g_total - s_total, type, periodes from croisement) d
                          where ecart <> 0 and (:type::text is null or type = :type) and (:periode::text is null or :periode = any(periodes))
                          group by paire, ecart having count(*) > 1) r
                        where rang <= 4 order by nb desc, abs(ecart) desc""")
                .param("type", type).param("periode", periode).query(EcartFrequent.class).list();
    }

    // ---- Export ----

    /** GET pour un lien direct, POST (formulaire) quand la recherche est une longue liste d'EPS. */
    @RequestMapping(path = "/export", method = {RequestMethod.GET, RequestMethod.POST})
    ResponseEntity<StreamingResponseBody> exporter(@ModelAttribute Filtre filtre) {
        String nom = "croisement-" + (filtre.categorie() == null ? "complet" : filtre.categorie().toLowerCase().replace('_', '-'))
                + "-" + LocalDate.now() + ".xlsx";
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(nom).build().toString())
                .body(out -> export.ecrire(filtre, out));
    }
}
