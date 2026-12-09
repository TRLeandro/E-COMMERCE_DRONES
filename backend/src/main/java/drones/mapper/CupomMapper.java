package drones.mapper;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Locale;

import drones.dto.cupom.CupomRequestDTO;
import drones.dto.cupom.CupomResponseDTO;
import drones.model.cupom.Cupom;
import drones.model.cupom.TipoDescontoCupom;

public final class CupomMapper {

    private CupomMapper() {
    }

    public static Cupom toEntity(CupomRequestDTO dto) {
        Cupom cupom = new Cupom();
        atualizarEntity(cupom, dto);
        return cupom;
    }

    public static void atualizarEntity(Cupom cupom, CupomRequestDTO dto) {
        cupom.setCodigo(dto.codigo() != null ? dto.codigo().trim().toUpperCase(Locale.ROOT) : null);
        cupom.setDescricao(dto.descricao() != null && !dto.descricao().isBlank() ? dto.descricao().trim() : null);
        cupom.setTipoDesconto(dto.tipoDesconto());
        cupom.setValorDesconto(dto.tipoDesconto() == TipoDescontoCupom.FRETE_GRATIS
                ? BigDecimal.ZERO
                : dto.valorDesconto());
        cupom.setValorMinimoPedido(dto.valorMinimoPedido());
        cupom.setDescontoMaximo(dto.tipoDesconto() == TipoDescontoCupom.PERCENTUAL ? dto.descontoMaximo() : null);
        cupom.setDataInicio(dto.dataInicio());
        cupom.setDataFim(dto.dataFim());
        cupom.setLimiteUsosTotal(dto.limiteUsosTotal());
        cupom.setLimiteUsosPorCliente(dto.limiteUsosPorCliente());
        if (dto.ativo() != null) {
            cupom.setAtivo(dto.ativo());
        }
    }

    public static CupomResponseDTO toResponseDTO(Cupom cupom) {
        return new CupomResponseDTO(
                cupom.getId(),
                cupom.getCodigo(),
                cupom.getDescricao(),
                cupom.getTipoDesconto() != null ? cupom.getTipoDesconto().name() : null,
                cupom.getValorDesconto(),
                cupom.getValorMinimoPedido(),
                cupom.getDescontoMaximo(),
                cupom.getDataInicio(),
                cupom.getDataFim(),
                cupom.getLimiteUsosTotal(),
                cupom.getUsosAtuais(),
                cupom.getLimiteUsosPorCliente(),
                cupom.isAtivo(),
                calcularSituacao(cupom, LocalDateTime.now()));
    }

    public static String calcularSituacao(Cupom cupom, LocalDateTime agora) {
        if (!cupom.isAtivo()) {
            return "INATIVO";
        }
        if (cupom.getLimiteUsosTotal() != null && cupom.getUsosAtuais() >= cupom.getLimiteUsosTotal()) {
            return "ESGOTADO";
        }
        if (cupom.getDataInicio() != null && agora.isBefore(cupom.getDataInicio())) {
            return "AGENDADO";
        }
        if (cupom.getDataFim() != null && agora.isAfter(cupom.getDataFim())) {
            return "ENCERRADO";
        }
        return "VIGENTE";
    }
}
