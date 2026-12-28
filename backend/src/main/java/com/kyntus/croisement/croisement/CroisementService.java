package com.kyntus.croisement.croisement;

import com.kyntus.croisement.config.AppProps;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/** Lance sql/croisement.sql. Toutes les règles sont dans ce fichier SQL, commentées. */
@Service
public class CroisementService {
    private static final Logger log = LoggerFactory.getLogger(CroisementService.class);

    private final JdbcTemplate jdbc;
    private final String[] etapes;

    public CroisementService(JdbcTemplate jdbc, AppProps props) throws IOException {
        this.jdbc = jdbc;
        this.etapes = new ClassPathResource("sql/croisement.sql").getContentAsString(StandardCharsets.UTF_8)
                .replace(":tolerance", props.tolerance().toPlainString())
                .split("(?m)^--;;\\s*$");
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void recalculer() {
        long debut = System.currentTimeMillis();
        jdbc.execute("set local work_mem = '256MB'");
        for (String etape : etapes) jdbc.execute(etape);
        log.info("Croisement recalculé en {} ms", System.currentTimeMillis() - debut);
    }
}
