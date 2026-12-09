package drones.repository;

import java.util.Optional;

import drones.model.cupom.CupomUso;
import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;

@ApplicationScoped
public class CupomUsoRepository implements PanacheRepository<CupomUso> {

    public long countUsosAtivosPorCupomEUsuario(Long cupomId, Long usuarioId) {
        if (cupomId == null || usuarioId == null) {
            return 0L;
        }
        return count("cupom.id = ?1 and usuario.id = ?2 and estornado = false", cupomId, usuarioId);
    }

    public Optional<CupomUso> findAtivoByPedidoId(Long pedidoId) {
        if (pedidoId == null) {
            return Optional.empty();
        }
        return find("pedido.id = ?1 and estornado = false", pedidoId).firstResultOptional();
    }

    public boolean existsByCupomId(Long cupomId) {
        if (cupomId == null) {
            return false;
        }
        return count("cupom.id = ?1", cupomId) > 0;
    }
}
