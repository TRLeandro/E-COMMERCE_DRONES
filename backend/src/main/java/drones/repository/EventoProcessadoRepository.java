package drones.repository;

import java.time.LocalDateTime;

import drones.model.messaging.EventoProcessado;
import io.quarkus.hibernate.orm.panache.PanacheRepositoryBase;
import jakarta.enterprise.context.ApplicationScoped;

/**
 * Repositório para controle de idempotência de mensagens consumidas do RabbitMQ.
 */
@ApplicationScoped
public class EventoProcessadoRepository implements PanacheRepositoryBase<EventoProcessado, String> {

    public boolean jaProcessado(String eventoId) {
        if (eventoId == null || eventoId.isBlank()) {
            return false;
        }
        return findById(eventoId) != null;
    }

    public void registrar(String eventoId, String fila) {
        if (eventoId == null || eventoId.isBlank()) {
            return;
        }
        EventoProcessado evento = new EventoProcessado();
        evento.setEventoId(eventoId);
        evento.setFila(fila);
        evento.setProcessadoEm(LocalDateTime.now());
        persist(evento);
    }
}
