# ==============================================================================
# Backend Quarkus 3.32 / Java 25 - Build multi-stage (runtime não-root)
# ==============================================================================
FROM docker.io/library/maven:3.9-eclipse-temurin-25 AS builder

WORKDIR /workspace

# Copia POM primeiro para aproveitar cache de dependências Maven
COPY pom.xml ./
RUN mvn -B dependency:go-offline

# Compila artefato fast-jar de produção (sem executar testes no container de build)
COPY src/ src/
RUN mvn -B package -DskipTests -Dquarkus.profile=prod

# ------------------------------------------------------------------------------
# Runtime enxuto OpenJDK 25 (usuário não-root UID 185)
# ------------------------------------------------------------------------------
FROM registry.access.redhat.com/ubi9/openjdk-25-runtime:1.24

ENV LANGUAGE='en_US:en' \
    QUARKUS_PROFILE='prod' \
    JAVA_OPTS_APPEND='-Dquarkus.http.host=0.0.0.0 -Djava.util.logging.manager=org.jboss.logmanager.LogManager' \
    JAVA_APP_JAR='/deployments/quarkus-run.jar'

COPY --from=builder --chown=185:0 /workspace/target/quarkus-app/lib/ /deployments/lib/
COPY --from=builder --chown=185:0 /workspace/target/quarkus-app/*.jar /deployments/
COPY --from=builder --chown=185:0 /workspace/target/quarkus-app/app/ /deployments/app/
COPY --from=builder --chown=185:0 /workspace/target/quarkus-app/quarkus/ /deployments/quarkus/

EXPOSE 8080
USER 185

ENTRYPOINT ["/opt/jboss/container/java/run/run-java.sh"]
