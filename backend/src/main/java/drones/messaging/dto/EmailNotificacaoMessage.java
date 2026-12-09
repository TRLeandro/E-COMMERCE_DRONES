package drones.messaging.dto;

import java.util.List;
import java.util.UUID;

/**
 * Mensagem trafegada na fila {@code notificacoes.email} para envio de e-mails com template Qute.
 */
public record EmailNotificacaoMessage(
        String eventoId,
        TipoEmailNotificacao tipo,
        String destinatario,
        String nomeDestinatario,
        Long pedidoId,
        Double valorTotal,
        String metodoPagamento,
        String enderecoResumo,
        List<ItemEmailDTO> itens,
        String codigoRastreio,
        String motivo,
        String prazoPagamento,
        String linkAcao,
        String tokenRecuperacao,
        Double subtotalItens,
        Double valorDesconto,
        String cupomCodigo,
        Double valorFrete,
        String modalidadeFrete,
        Integer prazoEntregaDias) {

    public static EmailNotificacaoMessage pedidoRecebido(
            String destinatario,
            String nomeDestinatario,
            Long pedidoId,
            Double valorTotal,
            String metodoPagamento,
            String enderecoResumo,
            List<ItemEmailDTO> itens,
            String prazoPagamento,
            String linkAcao) {
        return pedidoRecebido(
                destinatario, nomeDestinatario, pedidoId, valorTotal, metodoPagamento,
                enderecoResumo, itens, prazoPagamento, linkAcao,
                null, null, null, null, null, null);
    }

    public static EmailNotificacaoMessage pedidoRecebido(
            String destinatario,
            String nomeDestinatario,
            Long pedidoId,
            Double valorTotal,
            String metodoPagamento,
            String enderecoResumo,
            List<ItemEmailDTO> itens,
            String prazoPagamento,
            String linkAcao,
            Double subtotalItens,
            Double valorDesconto,
            String cupomCodigo,
            Double valorFrete,
            String modalidadeFrete,
            Integer prazoEntregaDias) {
        return new EmailNotificacaoMessage(
                UUID.randomUUID().toString(),
                TipoEmailNotificacao.PEDIDO_RECEBIDO,
                destinatario,
                nomeDestinatario,
                pedidoId,
                valorTotal,
                metodoPagamento,
                enderecoResumo,
                itens,
                null,
                null,
                prazoPagamento,
                linkAcao,
                null,
                subtotalItens,
                valorDesconto,
                cupomCodigo,
                valorFrete,
                modalidadeFrete,
                prazoEntregaDias);
    }

    public static EmailNotificacaoMessage pedidoConfirmado(
            String destinatario,
            String nomeDestinatario,
            Long pedidoId,
            Double valorTotal,
            String metodoPagamento,
            String enderecoResumo,
            List<ItemEmailDTO> itens,
            String linkAcao) {
        return pedidoConfirmado(
                destinatario, nomeDestinatario, pedidoId, valorTotal, metodoPagamento,
                enderecoResumo, itens, linkAcao,
                null, null, null, null, null, null);
    }

    public static EmailNotificacaoMessage pedidoConfirmado(
            String destinatario,
            String nomeDestinatario,
            Long pedidoId,
            Double valorTotal,
            String metodoPagamento,
            String enderecoResumo,
            List<ItemEmailDTO> itens,
            String linkAcao,
            Double subtotalItens,
            Double valorDesconto,
            String cupomCodigo,
            Double valorFrete,
            String modalidadeFrete,
            Integer prazoEntregaDias) {
        return new EmailNotificacaoMessage(
                UUID.randomUUID().toString(),
                TipoEmailNotificacao.PEDIDO_CONFIRMADO,
                destinatario,
                nomeDestinatario,
                pedidoId,
                valorTotal,
                metodoPagamento,
                enderecoResumo,
                itens,
                null,
                null,
                null,
                linkAcao,
                null,
                subtotalItens,
                valorDesconto,
                cupomCodigo,
                valorFrete,
                modalidadeFrete,
                prazoEntregaDias);
    }

    public static EmailNotificacaoMessage pagamentoRecusado(
            String destinatario,
            String nomeDestinatario,
            Long pedidoId,
            Double valorTotal,
            String metodoPagamento,
            String motivo,
            String prazoPagamento,
            String linkAcao) {
        return new EmailNotificacaoMessage(
                UUID.randomUUID().toString(),
                TipoEmailNotificacao.PAGAMENTO_RECUSADO,
                destinatario,
                nomeDestinatario,
                pedidoId,
                valorTotal,
                metodoPagamento,
                null,
                List.of(),
                null,
                motivo,
                prazoPagamento,
                linkAcao,
                null,
                null,
                null,
                null,
                null,
                null,
                null);
    }

    public static EmailNotificacaoMessage pedidoEnviado(
            String destinatario,
            String nomeDestinatario,
            Long pedidoId,
            String enderecoResumo,
            String codigoRastreio,
            String linkAcao) {
        return new EmailNotificacaoMessage(
                UUID.randomUUID().toString(),
                TipoEmailNotificacao.PEDIDO_ENVIADO,
                destinatario,
                nomeDestinatario,
                pedidoId,
                null,
                null,
                enderecoResumo,
                List.of(),
                codigoRastreio,
                null,
                null,
                linkAcao,
                null,
                null,
                null,
                null,
                null,
                null,
                null);
    }

    public static EmailNotificacaoMessage pedidoEntregue(
            String destinatario,
            String nomeDestinatario,
            Long pedidoId,
            String enderecoResumo,
            String linkAcao) {
        return new EmailNotificacaoMessage(
                UUID.randomUUID().toString(),
                TipoEmailNotificacao.PEDIDO_ENTREGUE,
                destinatario,
                nomeDestinatario,
                pedidoId,
                null,
                null,
                enderecoResumo,
                List.of(),
                null,
                null,
                null,
                linkAcao,
                null,
                null,
                null,
                null,
                null,
                null,
                null);
    }

    public static EmailNotificacaoMessage pedidoCancelado(
            String destinatario,
            String nomeDestinatario,
            Long pedidoId,
            Double valorTotal,
            String motivo,
            String linkAcao) {
        return new EmailNotificacaoMessage(
                UUID.randomUUID().toString(),
                TipoEmailNotificacao.PEDIDO_CANCELADO,
                destinatario,
                nomeDestinatario,
                pedidoId,
                valorTotal,
                null,
                null,
                List.of(),
                null,
                motivo,
                null,
                linkAcao,
                null,
                null,
                null,
                null,
                null,
                null,
                null);
    }

    public static EmailNotificacaoMessage recuperacaoSenha(
            String destinatario,
            String nomeDestinatario,
            String tokenRecuperacao,
            String linkAcao) {
        return new EmailNotificacaoMessage(
                UUID.randomUUID().toString(),
                TipoEmailNotificacao.RECUPERACAO_SENHA,
                destinatario,
                nomeDestinatario,
                null,
                null,
                null,
                null,
                List.of(),
                null,
                null,
                null,
                linkAcao,
                tokenRecuperacao,
                null,
                null,
                null,
                null,
                null,
                null);
    }
}
