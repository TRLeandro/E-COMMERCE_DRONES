package drones.mapper;

import java.util.List;

import drones.messaging.dto.EmailNotificacaoMessage;
import drones.messaging.dto.ItemEmailDTO;
import drones.model.pedido.ItemPedido;
import drones.model.pedido.Pedido;

/**
 * Converte snapshots de {@link Pedido} em payloads imutáveis para a fila {@code notificacoes.email}.
 */
public final class EmailNotificacaoMapper {

    private EmailNotificacaoMapper() {
    }

    public static EmailNotificacaoMessage paraPedidoRecebido(
            Pedido pedido,
            String metodoPagamento,
            String prazoPagamento,
            String linkAcao) {
        return EmailNotificacaoMessage.pedidoRecebido(
                pedido.getUsuario().getEmail(),
                pedido.getUsuario().getNomeCompleto(),
                pedido.getId(),
                pedido.getValorTotal(),
                metodoPagamento,
                resumirEndereco(pedido),
                mapearItens(pedido.getItens()),
                prazoPagamento,
                linkAcao,
                pedido.getSubtotalItens(),
                pedido.getValorDesconto(),
                pedido.getCupomCodigo(),
                pedido.getValorFrete(),
                pedido.getModalidadeFrete() != null ? pedido.getModalidadeFrete().name() : null,
                pedido.getPrazoEntregaDias());
    }

    public static EmailNotificacaoMessage paraPedidoConfirmado(
            Pedido pedido,
            String metodoPagamento,
            String linkAcao) {
        return EmailNotificacaoMessage.pedidoConfirmado(
                pedido.getUsuario().getEmail(),
                pedido.getUsuario().getNomeCompleto(),
                pedido.getId(),
                pedido.getValorTotal(),
                metodoPagamento,
                resumirEndereco(pedido),
                mapearItens(pedido.getItens()),
                linkAcao,
                pedido.getSubtotalItens(),
                pedido.getValorDesconto(),
                pedido.getCupomCodigo(),
                pedido.getValorFrete(),
                pedido.getModalidadeFrete() != null ? pedido.getModalidadeFrete().name() : null,
                pedido.getPrazoEntregaDias());
    }

    public static EmailNotificacaoMessage paraPedidoCancelado(
            Pedido pedido,
            String motivo,
            String linkAcao) {
        return EmailNotificacaoMessage.pedidoCancelado(
                pedido.getUsuario().getEmail(),
                pedido.getUsuario().getNomeCompleto(),
                pedido.getId(),
                pedido.getValorTotal(),
                motivo,
                linkAcao);
    }

    public static EmailNotificacaoMessage paraPagamentoRecusado(
            Pedido pedido,
            String metodoPagamento,
            String motivo,
            String prazoPagamento,
            String linkAcao) {
        return EmailNotificacaoMessage.pagamentoRecusado(
                pedido.getUsuario().getEmail(),
                pedido.getUsuario().getNomeCompleto(),
                pedido.getId(),
                pedido.getValorTotal(),
                metodoPagamento,
                motivo,
                prazoPagamento,
                linkAcao);
    }

    public static EmailNotificacaoMessage paraPedidoEnviado(
            Pedido pedido,
            String linkAcao) {
        return EmailNotificacaoMessage.pedidoEnviado(
                pedido.getUsuario().getEmail(),
                pedido.getUsuario().getNomeCompleto(),
                pedido.getId(),
                resumirEndereco(pedido),
                pedido.getCodigoRastreio(),
                linkAcao);
    }

    public static EmailNotificacaoMessage paraPedidoEntregue(
            Pedido pedido,
            String linkAcao) {
        return EmailNotificacaoMessage.pedidoEntregue(
                pedido.getUsuario().getEmail(),
                pedido.getUsuario().getNomeCompleto(),
                pedido.getId(),
                resumirEndereco(pedido),
                linkAcao);
    }

    public static List<ItemEmailDTO> mapearItens(List<ItemPedido> itens) {
        if (itens == null || itens.isEmpty()) {
            return List.of();
        }
        return itens.stream()
                .map(item -> new ItemEmailDTO(
                        item.getDrone() != null && item.getDrone().getNome() != null
                                ? item.getDrone().getNome()
                                : "Drone",
                        item.getQuantidade(),
                        item.getPrecoUnitario(),
                        item.getSubtotal()))
                .toList();
    }

    public static String resumirEndereco(Pedido pedido) {
        if (pedido == null || pedido.getRuaEntrega() == null) {
            return null;
        }
        return "%s, %s — %s/%s (CEP %s)".formatted(
                pedido.getRuaEntrega(),
                texto(pedido.getBairroEntrega()),
                texto(pedido.getCidadeEntrega()),
                texto(pedido.getEstadoEntrega()),
                texto(pedido.getCepEntrega()));
    }

    private static String texto(String valor) {
        return valor != null ? valor : "";
    }
}
