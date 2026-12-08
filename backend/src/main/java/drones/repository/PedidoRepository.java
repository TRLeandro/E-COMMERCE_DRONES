package drones.repository;

import java.time.LocalDateTime;
import java.util.List;

import drones.model.pedido.Pedido;
import drones.model.pedido.StatusPedido;
import io.quarkus.hibernate.orm.panache.PanacheQuery;
import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;

@ApplicationScoped
public class PedidoRepository implements PanacheRepository<Pedido> {
    @Transactional
    public void salvar(Pedido pedido) {
        persist(pedido);
    }

    public boolean marcarEstoqueEstornadoSePendente(Long id) {
        return update("estoqueEstornado = true where id = ?1 and estoqueEstornado = false", id) == 1;
    }

    public List<Pedido> findAllByUserId(Long usuarioId) {
        return find("usuario.id", usuarioId).list();
    }

    public List<Pedido> findByStatus(String status) {
        return find("statusPedido", status).list();
    }

    public List<Pedido> listarPedidosPendentes() {
        return find("statusPedido", StatusPedido.PENDENTE).list();
    }

    public io.quarkus.hibernate.orm.panache.PanacheQuery<Pedido> findByUsuarioId(Long usuarioId) {
        return find("usuario.id", usuarioId);
    }

    public io.quarkus.hibernate.orm.panache.PanacheQuery<Pedido> findByStatusAndUserId(StatusPedido status, Long usuarioId) {
        return find("statusPedido = ?1 and usuario.id = ?2", status, usuarioId);
    }

    public io.quarkus.hibernate.orm.panache.PanacheQuery<Pedido> findPedidosPendentes() {
        return find("statusPedido", StatusPedido.PENDENTE);
    }

    public List<Pedido> findPendentesExpirados(LocalDateTime limite) {
        return find("statusPedido = ?1 and expiraEm is not null and expiraEm <= ?2",
                StatusPedido.PENDENTE, limite).list();
    }

    public PanacheQuery<Pedido> findAllOrdenadoPorDataDesc() {
        return find("order by dataPedido desc, id desc");
    }

    public PanacheQuery<Pedido> findByStatusOrdenadoPorDataDesc(StatusPedido status) {
        return find("statusPedido = ?1 order by dataPedido desc, id desc", status);
    }

    public PanacheQuery<Pedido> findByUsuarioIdOrdenadoPorDataDesc(Long usuarioId) {
        return find("usuario.id = ?1 order by dataPedido desc, id desc", usuarioId);
    }
}
