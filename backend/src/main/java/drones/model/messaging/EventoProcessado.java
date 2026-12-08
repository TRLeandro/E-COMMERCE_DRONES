package drones.model.messaging;

import java.time.LocalDateTime;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Registro persistido para garantir idempotência no consumo de eventos das filas.
 */
@Entity
@Table(name = "evento_processado")
public class EventoProcessado {

    @Id
    @Column(length = 120)
    private String eventoId;

    @Column(nullable = false, length = 80)
    private String fila;

    @Column(nullable = false)
    private LocalDateTime processadoEm;

    public String getEventoId() {
        return eventoId;
    }

    public void setEventoId(String eventoId) {
        this.eventoId = eventoId;
    }

    public String getFila() {
        return fila;
    }

    public void setFila(String fila) {
        this.fila = fila;
    }

    public LocalDateTime getProcessadoEm() {
        return processadoEm;
    }

    public void setProcessadoEm(LocalDateTime processadoEm) {
        this.processadoEm = processadoEm;
    }
}
