package drones.dto.relatorios;

import java.util.Locale;

import drones.exception.ValidationException;

public enum PeriodoRelatorio {
    ULTIMOS_7_DIAS("7D", "Últimos 7 dias", 7),
    ULTIMOS_30_DIAS("30D", "Últimos 30 dias", 30),
    ULTIMOS_90_DIAS("90D", "Últimos 90 dias", 90),
    ULTIMOS_12_MESES("12M", "Últimos 12 meses", 365),
    TODO_PERIODO("ALL", "Todo o período", null),
    PERSONALIZADO("CUSTOM", "Período personalizado", null);

    private final String codigo;
    private final String rotulo;
    private final Integer dias;

    PeriodoRelatorio(String codigo, String rotulo, Integer dias) {
        this.codigo = codigo;
        this.rotulo = rotulo;
        this.dias = dias;
    }

    public String getCodigo() {
        return codigo;
    }

    public String getRotulo() {
        return rotulo;
    }

    public Integer getDias() {
        return dias;
    }

    public static PeriodoRelatorio fromCodigo(String valor) {
        if (valor == null || valor.isBlank()) {
            return ULTIMOS_30_DIAS;
        }
        String normalizado = valor.trim().toUpperCase(Locale.ROOT);
        for (PeriodoRelatorio item : values()) {
            if (item.codigo.equals(normalizado) || item.name().equals(normalizado)) {
                return item;
            }
        }
        throw new ValidationException(
                "Período inválido. Use 7D, 30D, 90D, 12M, ALL ou CUSTOM",
                "periodo");
    }
}
