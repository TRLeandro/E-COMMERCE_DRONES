package drones.services;

import java.util.Map;
import java.util.TreeMap;

import org.jboss.logging.Logger;

import drones.messaging.dto.EstornoEstoqueMessage;
import drones.model.drones.Drone;
import drones.model.pedido.ItemPedido;
import drones.model.pedido.Pedido;
import drones.repository.DroneRepository;
import drones.repository.EventoProcessadoRepository;
import drones.repository.PedidoRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

/**
 * Processa estornos de estoque de forma atômica, ordenada por ID de drone e idempotente.
 */
@ApplicationScoped
public class EstornoEstoqueService implements EstornoEstoqueServiceInterface {

    private static final Logger LOG = Logger.getLogger(EstornoEstoqueService.class);
    private static final String FILA_ESTORNO = "estoque.estorno";

    @Inject
    PedidoRepository pedidoRepository;

    @Inject
    DroneRepository droneRepository;

    @Inject
    EventoProcessadoRepository eventoProcessadoRepository;

    @Override
    @Transactional
    public boolean processarEstorno(EstornoEstoqueMessage mensagem) {
        if (mensagem == null || mensagem.pedidoId() == null) {
            throw new IllegalArgumentException("Mensagem de estorno de estoque inválida: pedidoId obrigatório");
        }

        if (eventoProcessadoRepository.jaProcessado(mensagem.eventoId())) {
            LOG.infof("Estorno ignorado por idempotência (eventoId=%s, pedidoId=%d)",
                    mensagem.eventoId(), mensagem.pedidoId());
            return false;
        }

        boolean bloqueou = pedidoRepository.marcarEstoqueEstornadoSePendente(mensagem.pedidoId());
        if (!bloqueou) {
            Pedido pedidoExistente = pedidoRepository.findById(mensagem.pedidoId());
            if (pedidoExistente == null) {
                LOG.warnf("Pedido não encontrado para estorno de estoque (eventoId=%s, pedidoId=%d)",
                        mensagem.eventoId(), mensagem.pedidoId());
                return false;
            }
            eventoProcessadoRepository.registrar(mensagem.eventoId(), FILA_ESTORNO);
            LOG.infof("Pedido já teve estoque estornado anteriormente (eventoId=%s, pedidoId=%d)",
                    mensagem.eventoId(), mensagem.pedidoId());
            return false;
        }

        Pedido pedido = pedidoRepository.findById(mensagem.pedidoId());
        Map<Long, Integer> quantidadesPorDrone = new TreeMap<>();
        for (ItemPedido item : pedido.getItens()) {
            if (item.getDrone() != null && item.getDrone().getId() != null && item.getQuantidade() > 0) {
                quantidadesPorDrone.merge(item.getDrone().getId(), item.getQuantidade(), Integer::sum);
            }
        }

        for (Map.Entry<Long, Integer> entrada : quantidadesPorDrone.entrySet()) {
            Drone drone = droneRepository.findByIdForUpdate(entrada.getKey());
            if (drone != null) {
                drone.setQuantidadeDisponivel(drone.getQuantidadeDisponivel() + entrada.getValue());
            }
        }

        eventoProcessadoRepository.registrar(mensagem.eventoId(), FILA_ESTORNO);
        LOG.infof("Estoque estornado com sucesso (eventoId=%s, pedidoId=%d, itens=%d, motivo=%s)",
                mensagem.eventoId(), mensagem.pedidoId(), quantidadesPorDrone.size(), mensagem.motivo());
        return true;
    }
}
