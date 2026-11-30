package drones.repository;

import java.util.List;

import drones.model.pedido.Pagamento;
import drones.model.pedido.StatusPagamento;
import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;

/**
 * Repositório polimórfico para consulta de tentativas de pagamento (PIX e Cartão).
 */
@ApplicationScoped
public class PagamentoRepository implements PanacheRepository<Pagamento> {

    public Pagamento findByAsaasPaymentId(String asaasPaymentId) {
        if (asaasPaymentId == null || asaasPaymentId.isBlank()) {
            return null;
        }
        return find("asaasPaymentId", asaasPaymentId).firstResult();
    }

    public List<Pagamento> findByPedidoIdOrderByIdDesc(Long pedidoId) {
        return find("pedido.id = ?1 order by id desc", pedidoId).list();
    }

    public Pagamento findUltimoByPedidoId(Long pedidoId) {
        return find("pedido.id = ?1 order by id desc", pedidoId).firstResult();
    }

    public List<Pagamento> findAtivosByPedidoId(Long pedidoId) {
        return find("pedido.id = ?1 and statusPagamento in (?2, ?3) order by id desc",
                pedidoId, StatusPagamento.PROCESSANDO, StatusPagamento.PENDENTE).list();
    }

    public Pagamento findAprovadoByPedidoId(Long pedidoId) {
        return find("pedido.id = ?1 and statusPagamento = ?2 order by id desc",
                pedidoId, StatusPagamento.APROVADO).firstResult();
    }
}
