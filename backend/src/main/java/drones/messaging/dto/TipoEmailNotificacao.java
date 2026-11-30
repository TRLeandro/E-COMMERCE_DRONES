package drones.messaging.dto;

/**
 * Tipos de e-mails transacionais suportados pela fila {@code notificacoes.email}.
 */
public enum TipoEmailNotificacao {
    PEDIDO_RECEBIDO,
    PEDIDO_CONFIRMADO,
    PAGAMENTO_RECUSADO,
    PEDIDO_ENVIADO,
    PEDIDO_ENTREGUE,
    PEDIDO_CANCELADO,
    RECUPERACAO_SENHA
}
