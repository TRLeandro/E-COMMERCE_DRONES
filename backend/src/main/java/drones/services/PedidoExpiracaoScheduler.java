package drones.services;

import java.time.LocalDateTime;
import java.util.List;

import org.jboss.logging.Logger;

import drones.model.pedido.Pedido;
import drones.repository.PedidoRepository;
import io.quarkus.scheduler.Scheduled;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

/**
 * Rotina agendada para cancelar pedidos pendentes cujo prazo de 24 horas expirou.
 */
@ApplicationScoped
public class PedidoExpiracaoScheduler {

    private static final Logger LOG = Logger.getLogger(PedidoExpiracaoScheduler.class);

    @Inject
    PedidoRepository pedidoRepository;

    @Inject
    PedidoServiceInterface pedidoService;

    @Scheduled(cron = "{app.pedidos.expiracao-cron}")
    public void executarExpiracaoAgendada() {
        expirarPedidosVencidos();
    }

    public int expirarPedidosVencidos() {
        List<Pedido> vencidos = pedidoRepository.findPendentesExpirados(LocalDateTime.now());
        int expirados = 0;
        for (Pedido pedido : vencidos) {
            try {
                Pedido resultado = pedidoService.expirarPedido(pedido.getId());
                if (resultado != null) {
                    expirados++;
                }
            } catch (Exception e) {
                LOG.errorf(e, "Erro ao expirar pedido pendente #%d", pedido.getId());
            }
        }
        if (expirados > 0) {
            LOG.infof("Rotina de expiração cancelou %d pedido(s) pendente(s) vencido(s)", expirados);
        }
        return expirados;
    }
}
