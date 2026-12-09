package drones.mapper;

import java.util.List;

import drones.dto.pedidos.ItemPedidoRequestDTO;
import drones.dto.pedidos.ItemPedidoResponseDTO;
import drones.dto.pedidos.PagamentoResumoResponseDTO;
import drones.dto.pedidos.PedidoRequestDTO;
import drones.dto.pedidos.PedidoResponseAnaliseAdminDTO;
import drones.dto.pedidos.PedidoResponseDTO;
import drones.model.pedido.ItemPedido;
import drones.model.pedido.Pagamento;
import drones.model.pedido.PagamentoPix;
import drones.model.pedido.Pedido;
import drones.repository.DroneRepository;

public class PedidoMapper {

    public static Pedido toEntity(PedidoRequestDTO dto) {
        Pedido pedido = new Pedido();

        if (dto.itens() != null && !dto.itens().isEmpty()) {
            DroneRepository droneRepository = new DroneRepository();
            pedido.setItens(
                    dto.itens().stream()
                            .map(itemDto -> toItemEntity(itemDto, pedido, droneRepository))
                            .toList()
                            .stream()
                            .collect(java.util.stream.Collectors.toList()));
        }

        return pedido;
    }

    public static ItemPedido toItemEntity(ItemPedidoRequestDTO dto, Pedido pedido, DroneRepository droneRepository) {
        ItemPedido item = new ItemPedido();
        item.setQuantidade(dto.quantidade());
        item.setPedido(pedido);

        if (dto.droneId() != null) {
            item.setDrone(droneRepository.findById(dto.droneId()));
        }

        return item;
    }

    public static PagamentoResumoResponseDTO toPagamentoResumoDTO(Pagamento pagamento) {
        if (pagamento == null) {
            return null;
        }
        String qrBase64 = null;
        String copiaECola = null;
        java.time.LocalDateTime pixExpiracao = null;
        if (pagamento instanceof PagamentoPix pix) {
            qrBase64 = pix.getPixQrCodeBase64();
            copiaECola = pix.getPixCopiaECola() != null ? pix.getPixCopiaECola() : pix.getChavePix();
            pixExpiracao = pix.getPixExpiracao();
        }
        return new PagamentoResumoResponseDTO(
                pagamento.getId(),
                pagamento.getMetodo(),
                pagamento.getValor() != null ? pagamento.getValor() : 0.0,
                pagamento.getStatusPagamento() != null ? pagamento.getStatusPagamento().name() : null,
                pagamento.getInvoiceUrl(),
                qrBase64,
                copiaECola,
                pixExpiracao,
                pagamento.getMotivoRecusa(),
                pagamento.getCriadoEm(),
                pagamento.getPagoEm());
    }

    public static PedidoResponseDTO toResponseDTO(Pedido pedido) {
        List<PagamentoResumoResponseDTO> pagamentosDto = pedido.getPagamentos() != null
                ? pedido.getPagamentos().stream().map(PedidoMapper::toPagamentoResumoDTO).toList()
                : List.of();
        PagamentoResumoResponseDTO ultimo = pagamentosDto.isEmpty() ? null : pagamentosDto.get(0);

        double subtotalExibicao = pedido.getSubtotalItens() > 0 ? pedido.getSubtotalItens() : pedido.getValorTotal();
        return new PedidoResponseDTO(
                pedido.getId(),
                pedido.getDataPedido(),
                subtotalExibicao,
                pedido.getValorDesconto(),
                pedido.getCupomCodigo(),
                pedido.getModalidadeFrete() != null ? pedido.getModalidadeFrete().name() : null,
                pedido.getValorFrete(),
                pedido.getPrazoEntregaDias(),
                pedido.getValorTotal(),
                pedido.getStatusPedido() != null ? pedido.getStatusPedido().name() : null,
                pedido.getUsuario() != null ? pedido.getUsuario().getId() : null,
                pedido.getItens() != null
                        ? pedido.getItens().stream().map(PedidoMapper::toItemResponseDTO).toList()
                        : List.of(),
                pedido.getRuaEntrega(),
                pedido.getBairroEntrega(),
                pedido.getCidadeEntrega(),
                pedido.getEstadoEntrega(),
                pedido.getCepEntrega(),
                pedido.getExpiraEm(),
                pedido.getCodigoRastreio(),
                pedido.getEnviadoEm(),
                pedido.getEntregueEm(),
                ultimo,
                pagamentosDto);
    }

    public static ItemPedidoResponseDTO toItemResponseDTO(ItemPedido item) {
        return new ItemPedidoResponseDTO(
                item.getId(),
                item.getDrone() != null ? item.getDrone().getId() : null,
                item.getDrone() != null ? item.getDrone().getNome() : null,
                item.getQuantidade(),
                item.getPrecoUnitario(),
                item.getSubtotal());
    }

    public static PedidoResponseAnaliseAdminDTO toResponseAnaliseAdminDTO(Pedido pedido) {
        PagamentoResumoResponseDTO ultimo = toPagamentoResumoDTO(pedido.getUltimoPagamento());
        double subtotalExibicao = pedido.getSubtotalItens() > 0 ? pedido.getSubtotalItens() : pedido.getValorTotal();
        return new PedidoResponseAnaliseAdminDTO(
                pedido.getId(),
                pedido.getDataPedido(),
                subtotalExibicao,
                pedido.getValorDesconto(),
                pedido.getCupomCodigo(),
                pedido.getModalidadeFrete() != null ? pedido.getModalidadeFrete().name() : null,
                pedido.getValorFrete(),
                pedido.getPrazoEntregaDias(),
                pedido.getValorTotal(),
                pedido.getStatusPedido() != null ? pedido.getStatusPedido().name() : null,
                pedido.getItens() != null
                        ? pedido.getItens().stream().map(PedidoMapper::toItemResponseDTO).toList()
                        : List.of(),
                pedido.getRuaEntrega(),
                pedido.getBairroEntrega(),
                pedido.getCidadeEntrega(),
                pedido.getEstadoEntrega(),
                pedido.getCepEntrega(),
                pedido.getUsuario() != null ? pedido.getUsuario().getId() : null,
                pedido.getUsuario() != null ? pedido.getUsuario().getCpf() : null,
                pedido.getUsuario() != null ? pedido.getUsuario().getNomeCompleto() : null,
                pedido.getExpiraEm(),
                pedido.getCodigoRastreio(),
                pedido.getEnviadoEm(),
                pedido.getEntregueEm(),
                ultimo);
    }
}
