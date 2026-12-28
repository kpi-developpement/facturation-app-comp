package com.kyntus.croisement.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.math.BigDecimal;
import java.nio.file.Path;
import java.util.List;

@ConfigurationProperties("app")
public record AppProps(Path depot, int lecteurs, BigDecimal tolerance, int zipMaxGo, List<String> origines) {}
