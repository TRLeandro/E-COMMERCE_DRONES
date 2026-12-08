package drones.repository;

import drones.model.usuario.TokenResetarSenha;
import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.LockModeType;
import jakarta.transaction.Transactional;
import jakarta.transaction.Transactional.TxType;

@ApplicationScoped
public class tokenRepository implements PanacheRepository<TokenResetarSenha> {

    public TokenResetarSenha findByToken(String token) {
        return find("token", token).firstResult();
    }

    public TokenResetarSenha findAtivoMaisRecentePorUsuario(Long usuarioId) {
        return find("usuario.id = ?1 and usado = false order by criadoEm desc, id desc", usuarioId)
                .firstResult();
    }

    public long invalidarTokensAtivosDoUsuario(Long usuarioId) {
        return update("usado = true where usuario.id = ?1 and usado = false", usuarioId);
    }

    @Transactional(TxType.REQUIRES_NEW)
    public int registrarTentativaIncorreta(Long tokenId, int maxTentativas) {
        TokenResetarSenha reset = findById(tokenId, LockModeType.PESSIMISTIC_WRITE);
        if (reset == null) {
            return maxTentativas;
        }
        int novasTentativas = reset.getTentativas() + 1;
        reset.setTentativas(novasTentativas);
        if (novasTentativas >= maxTentativas) {
            reset.setUsado(true);
        }
        flush();
        return novasTentativas;
    }

    @Transactional(TxType.REQUIRES_NEW)
    public void marcarComoUsadoEmNovaTransacao(Long tokenId) {
        TokenResetarSenha reset = findById(tokenId, LockModeType.PESSIMISTIC_WRITE);
        if (reset != null && !reset.isUsado()) {
            reset.setUsado(true);
            flush();
        }
    }
}
