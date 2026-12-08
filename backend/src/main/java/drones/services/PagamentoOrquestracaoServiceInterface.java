package drones.services;

import drones.messaging.dto.ProcessarPagamentoMessage;
import drones.messaging.dto.WebhookPagamentoMessage;
import drones.model.pedido.Pagamento;
import drones.model.pedido.Pedido;

/**
 * Orquestra cobranças assíncronas no Asaas, processamento de webhooks, retentativas em 24h e sincronização.
 */
public interface PagamentoOrquestracaoServiceInterface {

    Pagamento criarTentativaAssincrona(Pedido pedido, String metodoPagamento);

    Pagamento retentarPagamento(Long pedidoId, String metodoPagamento, String login, boolean isAdmin);

    Pagamento obterPagamentoAtual(Long pedidoId, String login, boolean isAdmin);

    boolean executarCriacaoCobranca(ProcessarPagamentoMessage mensagem);

    boolean processarEventoWebhook(WebhookPagamentoMessage mensagem);

    Pedido sincronizarStatusComGateway(Long pedidoId, String login, boolean isAdmin);
}
