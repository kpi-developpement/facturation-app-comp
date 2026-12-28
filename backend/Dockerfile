FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src src
RUN mvn -q -B -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd -r app && mkdir depot && chown app depot
COPY --from=build /src/target/croisement.jar .
USER app
EXPOSE 2538
CMD ["java", "-jar", "croisement.jar"]
