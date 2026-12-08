package drones.dto.relatorios;

import java.util.Locale;

import drones.exception.ValidationException;

public enum TipoRelatorioCsv {
    TOP_DRONES("top-drones", "top-drones"),
    FATURAMENTO_MARCAS("faturamento-marcas", "faturamento-por-marca"),
    ESTOQUE_BAIXO("estoque-baixo", "alertas-estoque"),
    VENDAS_ESTADOS("vendas-estados", "vendas-por-estado"),
    PROMOCOES("promocoes", "promocoes-ativas-agendadas");

    private final String slug;
    private final String prefixoArquivo;

    TipoRelatorioCsv(String slug, String prefixoArquivo) {
        this.slug = slug;
        this.prefixoArquivo = prefixoArquivo;
    }

    public String getSlug() {
        return slug;
    }

    public String getPrefixoArquivo() {
        return prefixoArquivo;
    }

    public static TipoRelatorioCsv fromSlug(String valor) {
        if (valor == null || valor.isBlank()) {
            throw new ValidationException("Tipo de relatório CSV é obrigatório.", "tipo");
        }
        String normalizado = valor.trim().toLowerCase(Locale.ROOT);
        for (TipoRelatorioCsv tipo : values()) {
            if (tipo.slug.equals(normalizado) || tipo.name().toLowerCase(Locale.ROOT).equals(normalizado)) {
                return tipo;
            }
        }
        throw new ValidationException(
                "Tipo de relatório CSV inválido. Valores aceitos: top-drones, faturamento-marcas, estoque-baixo, vendas-estados ou promocoes.",
                "tipo");
    }
}
