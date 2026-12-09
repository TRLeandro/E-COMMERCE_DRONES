package drones.services;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.eclipse.microprofile.config.inject.ConfigProperty;

import drones.dto.frete.CalculoFreteRequestDTO;
import drones.dto.frete.CalculoFreteResponseDTO;
import drones.dto.frete.ItemFreteRequestDTO;
import drones.dto.frete.OpcaoFreteResponseDTO;
import drones.exception.ValidationException;
import drones.model.drones.Drone;
import drones.model.pedido.ItemPedido;
import drones.model.pedido.ModalidadeFrete;
import drones.model.promocao.Promocao;
import drones.repository.DroneRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;

@ApplicationScoped
public class FreteService implements FreteServiceInterface {

    private static final double PESO_MINIMO_EMBALAGEM_GRAMAS = 350.0;
    private static final Set<String> UFS_VIZINHAS_OU_FRONTEIRA_TO = Set.of(
            "GO", "DF", "MT", "MS", "PA", "MA", "BA", "PI");
    private static final Set<String> UFS_SUDESTE_NORDESTE = Set.of(
            "SP", "RJ", "MG", "ES", "SE", "PE", "AL", "PB", "RN", "CE");

    private record DestinoCep(String uf, String regiao) {
    }

    private record TarifaBase(double economico, int prazoEconomico, double expresso, int prazoExpresso) {
    }

    @Inject
    DroneRepository droneRepository;

    @ConfigProperty(name = "app.frete.uf-origem", defaultValue = "TO")
    String ufOrigem;

    @ConfigProperty(name = "app.frete.valor-frete-gratis", defaultValue = "5000.00")
    double valorMinimoFreteGratis;

    @Override
    public CalculoFreteResponseDTO calcular(CalculoFreteRequestDTO requisicao) {
        if (requisicao == null) {
            throw new ValidationException("Dados para cálculo de frete são obrigatórios");
        }
        if (requisicao.itens() == null || requisicao.itens().isEmpty()) {
            throw new ValidationException("Informe ao menos um item para calcular o frete", "itens");
        }

        LocalDateTime agora = LocalDateTime.now();
        double pesoTotalGramas = 0.0;
        double subtotalItens = 0.0;

        for (ItemFreteRequestDTO item : requisicao.itens()) {
            if (item == null || item.droneId() == null || item.droneId() <= 0) {
                throw new ValidationException("Drone inválido para cálculo de frete", "droneId");
            }
            if (item.quantidade() <= 0) {
                throw new ValidationException("A quantidade deve ser maior que zero", "quantidade");
            }
            Drone drone = droneRepository.findById(item.droneId());
            if (drone == null || !drone.isAtiva()) {
                throw new ValidationException("Drone não encontrado ou inativo para cálculo de frete", "droneId");
            }

            double pesoUnitario = Math.max(drone.getPesoDecolagem(), PESO_MINIMO_EMBALAGEM_GRAMAS);
            pesoTotalGramas += pesoUnitario * item.quantidade();
            subtotalItens += calcularPrecoComPromocao(drone, agora) * item.quantidade();
        }

        return montarResposta(requisicao.cepDestino(), pesoTotalGramas, arredondar2(subtotalItens));
    }

    @Override
    public CalculoFreteResponseDTO calcularParaItens(
            String cepDestino,
            List<ItemPedido> itensComPreco,
            double subtotalItens) {
        if (itensComPreco == null || itensComPreco.isEmpty()) {
            throw new ValidationException("O pedido deve conter ao menos um item para calcular o frete", "itens");
        }
        double pesoTotalGramas = 0.0;
        for (ItemPedido item : itensComPreco) {
            if (item.getDrone() == null) {
                throw new ValidationException("Drone do item não encontrado", "droneId");
            }
            double pesoUnitario = Math.max(item.getDrone().getPesoDecolagem(), PESO_MINIMO_EMBALAGEM_GRAMAS);
            pesoTotalGramas += pesoUnitario * Math.max(1, item.getQuantidade());
        }
        return montarResposta(cepDestino, pesoTotalGramas, arredondar2(subtotalItens));
    }

    @Override
    public OpcaoFreteResponseDTO selecionarModalidade(
            CalculoFreteResponseDTO calculo,
            ModalidadeFrete modalidade) {
        ModalidadeFrete alvo = modalidade != null ? modalidade : ModalidadeFrete.ECONOMICO;
        return calculo.opcoes().stream()
                .filter(op -> op.modalidade().equals(alvo.name()))
                .findFirst()
                .orElseThrow(() -> new ValidationException("Modalidade de frete inválida", "modalidadeFrete"));
    }

    public static double calcularPrecoComPromocao(Drone drone, LocalDateTime agora) {
        if (drone == null) {
            return 0.0;
        }
        double precoOriginal = drone.getPreco();
        Promocao promocao = drone.getPromocao();
        if (promocao == null
                || promocao.getDataInicio() == null
                || promocao.getDataFim() == null
                || agora.isBefore(promocao.getDataInicio())
                || agora.isAfter(promocao.getDataFim())
                || promocao.getPercentualDesconto() == null) {
            return arredondar2(precoOriginal);
        }
        double percentual = promocao.getPercentualDesconto().doubleValue();
        return arredondar2(precoOriginal * (1.0 - percentual / 100.0));
    }

    private CalculoFreteResponseDTO montarResposta(
            String cepDestino,
            double pesoTotalGramas,
            double subtotalItens) {
        String cepLimpo = limparEValidarCep(cepDestino);
        DestinoCep destino = resolverDestinoPorCep(cepLimpo);
        TarifaBase tarifa = resolverTarifaBase(destino.uf());

        int quilosExtras = Math.max(0, (int) Math.ceil((pesoTotalGramas - 1000.0) / 1000.0));
        double seguroEconomico = subtotalItens > 0 ? Math.min(45.0, subtotalItens * 0.003) : 0.0;
        double seguroExpresso = subtotalItens > 0 ? Math.min(65.0, subtotalItens * 0.004) : 0.0;

        double valorEconomicoOriginal = arredondar2(tarifa.economico() + (quilosExtras * 8.50) + seguroEconomico);
        double valorExpressoOriginal = arredondar2(tarifa.expresso() + (quilosExtras * 15.00) + seguroExpresso);

        boolean freteEconomicoGratis = valorMinimoFreteGratis > 0 && subtotalItens >= valorMinimoFreteGratis;
        double valorEconomicoFinal = freteEconomicoGratis ? 0.0 : valorEconomicoOriginal;

        String cepFormatado = cepLimpo.substring(0, 5) + "-" + cepLimpo.substring(5);

        OpcaoFreteResponseDTO economico = new OpcaoFreteResponseDTO(
                ModalidadeFrete.ECONOMICO.name(),
                "Frete Econômico (PAC)",
                valorEconomicoFinal,
                valorEconomicoOriginal,
                freteEconomicoGratis,
                tarifa.prazoEconomico(),
                freteEconomicoGratis
                        ? "Frete grátis automático para pedidos a partir de R$ " + formatarLimite(valorMinimoFreteGratis)
                        : "Entrega padrão com rastreamento para " + destino.uf());

        OpcaoFreteResponseDTO expresso = new OpcaoFreteResponseDTO(
                ModalidadeFrete.EXPRESSO.name(),
                "Frete Expresso (SEDEX)",
                valorExpressoOriginal,
                valorExpressoOriginal,
                false,
                tarifa.prazoExpresso(),
                "Entrega prioritária aérea/rodoviária para " + destino.uf());

        return new CalculoFreteResponseDTO(
                cepFormatado,
                destino.uf(),
                destino.regiao(),
                arredondar2(pesoTotalGramas),
                subtotalItens,
                arredondar2(valorMinimoFreteGratis),
                List.of(economico, expresso));
    }

    private TarifaBase resolverTarifaBase(String ufDestino) {
        String origem = ufOrigem != null ? ufOrigem.trim().toUpperCase(Locale.ROOT) : "TO";
        if (origem.equals(ufDestino)) {
            return new TarifaBase(24.90, 3, 44.90, 1);
        }
        if (UFS_VIZINHAS_OU_FRONTEIRA_TO.contains(ufDestino)) {
            return new TarifaBase(39.90, 5, 74.90, 2);
        }
        if (UFS_SUDESTE_NORDESTE.contains(ufDestino)) {
            return new TarifaBase(49.90, 7, 89.90, 3);
        }
        return new TarifaBase(59.90, 9, 109.90, 4);
    }

    private String limparEValidarCep(String cep) {
        if (cep == null || cep.isBlank()) {
            throw new ValidationException("CEP de destino é obrigatório", "cepDestino");
        }
        String digits = cep.replaceAll("\\D", "");
        if (!digits.matches("\\d{8}")) {
            throw new ValidationException("CEP deve conter exatamente 8 dígitos", "cepDestino");
        }
        return digits;
    }

    private DestinoCep resolverDestinoPorCep(String cepLimpo) {
        int prefixo = Integer.parseInt(cepLimpo.substring(0, 5));

        if (prefixo >= 1000 && prefixo <= 19999) {
            return new DestinoCep("SP", "Sudeste");
        }
        if (prefixo >= 20000 && prefixo <= 28999) {
            return new DestinoCep("RJ", "Sudeste");
        }
        if (prefixo >= 29000 && prefixo <= 29999) {
            return new DestinoCep("ES", "Sudeste");
        }
        if (prefixo >= 30000 && prefixo <= 39999) {
            return new DestinoCep("MG", "Sudeste");
        }
        if (prefixo >= 40000 && prefixo <= 48999) {
            return new DestinoCep("BA", "Nordeste");
        }
        if (prefixo >= 49000 && prefixo <= 49999) {
            return new DestinoCep("SE", "Nordeste");
        }
        if (prefixo >= 50000 && prefixo <= 56999) {
            return new DestinoCep("PE", "Nordeste");
        }
        if (prefixo >= 57000 && prefixo <= 57999) {
            return new DestinoCep("AL", "Nordeste");
        }
        if (prefixo >= 58000 && prefixo <= 58999) {
            return new DestinoCep("PB", "Nordeste");
        }
        if (prefixo >= 59000 && prefixo <= 59999) {
            return new DestinoCep("RN", "Nordeste");
        }
        if (prefixo >= 60000 && prefixo <= 63999) {
            return new DestinoCep("CE", "Nordeste");
        }
        if (prefixo >= 64000 && prefixo <= 64999) {
            return new DestinoCep("PI", "Nordeste");
        }
        if (prefixo >= 65000 && prefixo <= 65999) {
            return new DestinoCep("MA", "Nordeste");
        }
        if (prefixo >= 66000 && prefixo <= 68899) {
            return new DestinoCep("PA", "Norte");
        }
        if (prefixo >= 68900 && prefixo <= 68999) {
            return new DestinoCep("AP", "Norte");
        }
        if ((prefixo >= 69000 && prefixo <= 69299) || (prefixo >= 69400 && prefixo <= 69899)) {
            return new DestinoCep("AM", "Norte");
        }
        if (prefixo >= 69300 && prefixo <= 69399) {
            return new DestinoCep("RR", "Norte");
        }
        if (prefixo >= 69900 && prefixo <= 69999) {
            return new DestinoCep("AC", "Norte");
        }
        if ((prefixo >= 70000 && prefixo <= 72799) || (prefixo >= 73000 && prefixo <= 73699)) {
            return new DestinoCep("DF", "Centro-Oeste");
        }
        if ((prefixo >= 72800 && prefixo <= 72999) || (prefixo >= 73700 && prefixo <= 76799)) {
            return new DestinoCep("GO", "Centro-Oeste");
        }
        if (prefixo >= 76800 && prefixo <= 76999) {
            return new DestinoCep("RO", "Norte");
        }
        if (prefixo >= 77000 && prefixo <= 77999) {
            return new DestinoCep("TO", "Norte");
        }
        if (prefixo >= 78000 && prefixo <= 78899) {
            return new DestinoCep("MT", "Centro-Oeste");
        }
        if (prefixo >= 79000 && prefixo <= 79999) {
            return new DestinoCep("MS", "Centro-Oeste");
        }
        if (prefixo >= 80000 && prefixo <= 87999) {
            return new DestinoCep("PR", "Sul");
        }
        if (prefixo >= 88000 && prefixo <= 89999) {
            return new DestinoCep("SC", "Sul");
        }
        if (prefixo >= 90000 && prefixo <= 99999) {
            return new DestinoCep("RS", "Sul");
        }

        throw new ValidationException("CEP fora da área de cobertura nacional", "cepDestino");
    }

    private static double arredondar2(double valor) {
        if (!Double.isFinite(valor)) {
            return 0.0;
        }
        return BigDecimal.valueOf(valor).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private static String formatarLimite(double valor) {
        return String.format(Locale.of("pt", "BR"), "%,.2f", valor);
    }
}
