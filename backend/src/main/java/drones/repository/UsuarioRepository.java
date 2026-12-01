package drones.repository;

import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

import drones.model.usuario.Perfil;
import drones.model.usuario.Usuario;
import io.quarkus.hibernate.orm.panache.PanacheQuery;
import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;

@ApplicationScoped
public class UsuarioRepository implements PanacheRepository<Usuario> {

    public Optional<Usuario> findByLogin(String login) {
        return find("login", login).firstResultOptional();
    }

    public Optional<Usuario> findByKeycloakId(String keycloakId) {
        return find("keycloakId", keycloakId).firstResultOptional();
    }

    public PanacheQuery<Usuario> findActiveByLoginContaining(String login) {
        return find("ativo = true AND perfil = ?1 AND login ILIKE ?2", Perfil.ADMIN, "%" + login + "%");
    }

    public Usuario findByEmail(String email) {
        return find("email", email).firstResult();
    }

    public Usuario findByEmailIgnoreCase(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        return find("lower(email) = ?1", email.trim().toLowerCase(Locale.ROOT)).firstResult();
    }

     @Transactional
    public boolean softDelete(Long id) {
        Usuario usuario = find("id = ?1 and ativo = true", id)
                .firstResult();

        if (usuario == null) {
            return false;
        }

        String identificador = UUID.randomUUID().toString();

        usuario.setEmail("deleted_" + identificador + "@invalid.local");
        usuario.setLogin("deleted_" + identificador);
        usuario.setAtivo(false);

        return true;
    }
}