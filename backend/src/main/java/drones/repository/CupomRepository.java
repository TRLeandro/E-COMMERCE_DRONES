package drones.repository;

import java.util.Locale;
import java.util.Optional;

import drones.model.cupom.Cupom;
import io.quarkus.hibernate.orm.panache.PanacheQuery;
import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.LockModeType;

@ApplicationScoped
public class CupomRepository implements PanacheRepository<Cupom> {

    public Optional<Cupom> findByCodigoIgnoreCase(String codigo) {
        if (codigo == null || codigo.isBlank()) {
            return Optional.empty();
        }
        return find("UPPER(codigo) = ?1", codigo.trim().toUpperCase(Locale.ROOT)).firstResultOptional();
    }

    public Optional<Cupom> findByCodigoForUpdate(String codigo) {
        if (codigo == null || codigo.isBlank()) {
            return Optional.empty();
        }
        return find("UPPER(codigo) = ?1", codigo.trim().toUpperCase(Locale.ROOT))
                .withLock(LockModeType.PESSIMISTIC_WRITE)
                .firstResultOptional();
    }

    public Cupom findByIdForUpdate(Long id) {
        if (id == null) {
            return null;
        }
        return findById(id, LockModeType.PESSIMISTIC_WRITE);
    }

    public PanacheQuery<Cupom> findAllOrdenado() {
        return find("order by id desc");
    }

    public PanacheQuery<Cupom> findByCodigoOuDescricaoContaining(String termo) {
        String filtro = "%" + termo.trim().toLowerCase(Locale.ROOT) + "%";
        return find("LOWER(codigo) LIKE ?1 OR LOWER(COALESCE(descricao, '')) LIKE ?1 order by id desc", filtro);
    }
}
