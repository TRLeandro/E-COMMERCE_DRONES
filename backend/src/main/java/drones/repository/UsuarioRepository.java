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

    public boolean existsByCpfAndIdNot(String cpf, Long id) {
        if (cpf == null || cpf.isBlank()) {
            return false;
        }

        String apenasDigitos = cpf.replaceAll("\\D", "");
        if (apenasDigitos.length() != 11) {
            return id == null
                    ? count("cpf = ?1", cpf.trim()) > 0
                    : count("cpf = ?1 and id <> ?2", cpf.trim(), id) > 0;
        }

        String cpfFormatado = apenasDigitos.substring(0, 3) + "."
                + apenasDigitos.substring(3, 6) + "."
                + apenasDigitos.substring(6, 9) + "-"
                + apenasDigitos.substring(9, 11);

        return id == null
                ? count("cpf = ?1 or cpf = ?2", apenasDigitos, cpfFormatado) > 0
                : count("(cpf = ?1 or cpf = ?2) and id <> ?3", apenasDigitos, cpfFormatado, id) > 0;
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