package com.kyntus.croisement;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class CroisementApplication {
    public static void main(String[] args) {
        SpringApplication.run(CroisementApplication.class, args);
    }
}
