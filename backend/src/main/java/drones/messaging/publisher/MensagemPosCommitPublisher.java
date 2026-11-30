package drones.messaging.publisher;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import drones.messaging.dto.EmailNotificacaoMessage;
import drones.messaging.dto.EstornoEstoqueMessage;
import drones.messaging.dto.ProcessarPagamentoMessage;
import drones.messaging.dto.WebhookPagamentoMessage;
import drones.messaging.event.EmailNotificacaoEvent;
import drones.messaging.event.EstornoEstoqueEvent;
import drones.messaging.event.ProcessarPagamentoEvent;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.enterprise.event.TransactionPhase;
import jakarta.inject.Inject;
import org.eclipse.microprofile.reactive.messaging.Channel;
import org.eclipse.microprofile.reactive.messaging.Emitter;
import org.jboss.logging.Logger;

/**
 * Publica mensagens no RabbitMQ somente após o commit bem-sucedido da transação no PostgreSQL.
 */
@ApplicationScoped
public class MensagemPosCommitPublisher {

    private static final Logger LOG = Logger.getLogger(MensagemPosCommitPublisher.class);

    @Inject
    @Channel("notificacoes-email-out")
    Emitter<String> emailEmitter;

    @Inject
    @Channel("estoque-estorno-out")
    Emitter<String> estoqueEstornoEmitter;

    @Inject
    @Channel("pagamentos-processamento-out")
    Emitter<String> pagamentoProcessamentoEmitter;

    @Inject
    @Channel("pagamentos-webhooks-out")
    Emitter<String> pagamentoWebhookEmitter;

    @Inject
    ObjectMapper objectMapper;

    public void aoPublicarEmail(@Observes(during = TransactionPhase.AFTER_SUCCESS) EmailNotificacaoEvent event) {
        if (event == null || event.payload() == null) {
            return;
        }
        EmailNotificacaoMessage mensagem = event.payload();
        String json = serializar(mensagem);
        emailEmitter.send(json).whenComplete((ignored, erro) -> {
            if (erro != null) {
                LOG.errorf(erro, "Falha ao publicar e-mail na fila notificacoes.email (eventoId=%s, tipo=%s, pedidoId=%s)",
                        mensagem.eventoId(), mensagem.tipo(), mensagem.pedidoId());
                return;
            }
            LOG.infof("Evento publicado em notificacoes.email (eventoId=%s, tipo=%s, pedidoId=%s)",
                    mensagem.eventoId(), mensagem.tipo(), mensagem.pedidoId());
        });
    }

    public void aoPublicarEstornoEstoque(@Observes(during = TransactionPhase.AFTER_SUCCESS) EstornoEstoqueEvent event) {
        if (event == null || event.payload() == null) {
            return;
        }
        EstornoEstoqueMessage mensagem = event.payload();
        String json = serializar(mensagem);
        estoqueEstornoEmitter.send(json).whenComplete((ignored, erro) -> {
            if (erro != null) {
                LOG.errorf(erro, "Falha ao publicar estorno na fila estoque.estorno (eventoId=%s, pedidoId=%s)",
                        mensagem.eventoId(), mensagem.pedidoId());
                return;
            }
            LOG.infof("Evento publicado em estoque.estorno (eventoId=%s, pedidoId=%s)",
                    mensagem.eventoId(), mensagem.pedidoId());
        });
    }

    public void aoPublicarProcessamentoPagamento(
            @Observes(during = TransactionPhase.AFTER_SUCCESS) ProcessarPagamentoEvent event) {
        if (event == null || event.payload() == null) {
            return;
        }
        ProcessarPagamentoMessage mensagem = event.payload();
        String json = serializar(mensagem);
        pagamentoProcessamentoEmitter.send(json).whenComplete((ignored, erro) -> {
            if (erro != null) {
                LOG.errorf(erro,
                        "Falha ao publicar cobrança em pagamentos.processamento (eventoId=%s, pedidoId=%s, pagamentoId=%s)",
                        mensagem.eventoId(), mensagem.pedidoId(), mensagem.pagamentoId());
                return;
            }
            LOG.infof("Evento publicado em pagamentos.processamento (eventoId=%s, pedidoId=%s, pagamentoId=%s)",
                    mensagem.eventoId(), mensagem.pedidoId(), mensagem.pagamentoId());
        });
    }

    public void publicarWebhookPagamento(WebhookPagamentoMessage mensagem) {
        if (mensagem == null) {
            return;
        }
        String json = serializar(mensagem);
        pagamentoWebhookEmitter.send(json).whenComplete((ignored, erro) -> {
            if (erro != null) {
                LOG.errorf(erro,
                        "Falha ao publicar evento em pagamentos.webhooks (eventoId=%s, tipo=%s, asaasPaymentId=%s)",
                        mensagem.eventoId(), mensagem.tipoEvento(), mensagem.asaasPaymentId());
                return;
            }
            LOG.infof("Evento publicado em pagamentos.webhooks (eventoId=%s, tipo=%s, asaasPaymentId=%s)",
                    mensagem.eventoId(), mensagem.tipoEvento(), mensagem.asaasPaymentId());
        });
    }

    private String serializar(Object payload) {
        try {
            return objectMapper.writeValueAsString(payload);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Erro ao serializar mensagem para a fila", e);
        }
    }
}
