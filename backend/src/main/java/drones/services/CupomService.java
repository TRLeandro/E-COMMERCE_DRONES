package drones.services;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

import org.eclipse.microprofile.config.inject.ConfigProperty;

import drones.dto.cupom.ValidarCupomRequestDTO;
import drones.dto.cupom.ValidarCupomResponseDTO;
import drones.dto.frete.CalculoFreteRequestDTO;
import drones.dto.frete.CalculoFreteResponseDTO;
import drones.dto.frete.ItemFreteRequestDTO;
import drones.dto.frete.OpcaoFreteResponseDTO;
import drones.dto.pedidos.ItemPedidoRequestDTO;
import drones.exception.ValidationException;
import drones.model.cupom.Cupom;
import drones.model.cupom.CupomUso;
import drones.model.cupom.TipoDescontoCupom;
import drones.model.drones.Drone;
import drones.model.fornecedor.Endereco;
import drones.model.pedido.ModalidadeFrete;
import drones.model.pedido.Pedido;
import drones.model.usuario.Usuario;
import drones.repository.CupomRepository;
import drones.repository.CupomUsoRepository;
import drones.repository.DroneRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

@ApplicationScoped
public class CupomService implements CupomServiceInterface {

    @Inject
    CupomRepository cupomRepository;

    @Inject
    CupomUsoRepository cupomUsoRepository;

    @Inject
    DroneRepository droneRepository;

    @Inject
    AdminServiceInterface usuarioService;

    @Inject
    FreteServiceInterface freteService;

    @ConfigProperty(name = "app.pagamento.valor-minimo-asaas", defaultValue = "5.00")
    double valorMinimoAsaas;

    @Override
    @Transactional
    public Cupom criar(Cupom cupom) {
        validarCupomCadastro(cupom, null);
        cupom.setUsosAtuais(0);
        cupomRepository.persist(cupom);
        return cupom;
    }

    @Override
    @Transactional
    public Cupom atualizar(Long id, Cupom dados) {
        if (id == null || id <= 0) {
            throw new ValidationException("Id do cupom inválido", "id");
        }
        Cupom existente = cupomRepository.findById(id);
        if (existente == null) {
            throw new ValidationException("Cupom não encontrado", "id");
        }
        validarCupomCadastro(dados, id);

        existente.setCodigo(dados.getCodigo());
        existente.setDescricao(dados.getDescricao());
        existente.setTipoDesconto(dados.getTipoDesconto());
        existente.setValorDesconto(dados.getValorDesconto());
        existente.setValorMinimoPedido(dados.getValorMinimoPedido());
        existente.setDescontoMaximo(dados.getDescontoMaximo());
        existente.setDataInicio(dados.getDataInicio());
        existente.setDataFim(dados.getDataFim());
        existente.setLimiteUsosTotal(dados.getLimiteUsosTotal());
        existente.setLimiteUsosPorCliente(dados.getLimiteUsosPorCliente());
        existente.setAtivo(dados.isAtivo());
        return existente;
    }

    @Override
    public Cupom buscarPorId(Long id) {
        if (id == null || id <= 0) {
            throw new ValidationException("Id do cupom inválido", "id");
        }
        Cupom cupom = cupomRepository.findById(id);
        if (cupom == null) {
            throw new ValidationException("Cupom não encontrado", "id");
        }
        return cupom;
    }

    @Override
    public List<Cupom> buscarTodos(int page, int pageSize, String termo) {
        if (termo != null && !termo.isBlank()) {
            return cupomRepository.findByCodigoOuDescricaoContaining(termo).page(page, pageSize).list();
        }
        return cupomRepository.findAllOrdenado().page(page, pageSize).list();
    }

    @Override
    public long count(String termo) {
        if (termo != null && !termo.isBlank()) {
            return cupomRepository.findByCodigoOuDescricaoContaining(termo).count();
        }
        return cupomRepository.count();
    }

    @Override
    @Transactional
    public Cupom alternarAtivo(Long id, boolean ativo) {
        Cupom cupom = buscarPorId(id);
        cupom.setAtivo(ativo);
        return cupom;
    }

    @Override
    @Transactional
    public void deletar(Long id) {
        Cupom cupom = buscarPorId(id);
        if (cupomUsoRepository.existsByCupomId(id)) {
            throw new ValidationException(
                    "Cupom já utilizado em pedidos; desative-o em vez de excluir",
                    "id");
        }
        cupomRepository.delete(cupom);
    }

    @Override
    @Transactional
    public ValidarCupomResponseDTO validarPrevia(ValidarCupomRequestDTO requisicao, String login) {
        if (requisicao == null) {
            throw new ValidationException("Dados para validação do cupom são obrigatórios");
        }
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }
        Usuario usuario = usuarioService.buscarPorLogin(login);
        if (usuario == null) {
            throw new ValidationException("Usuário não encontrado", "usuario");
        }

        String cepDestino = resolverCepDestino(usuario, requisicao.enderecoId(), requisicao.cepDestino());
        LocalDateTime agora = LocalDateTime.now();

        double subtotalItens = 0.0;
        for (ItemPedidoRequestDTO item : requisicao.itens()) {
            Drone drone = droneRepository.findById(item.droneId());
            if (drone == null || !drone.isAtiva()) {
                throw new ValidationException("Drone não encontrado ou indisponível", "droneId");
            }
            subtotalItens += FreteService.calcularPrecoComPromocao(drone, agora) * item.quantidade();
        }
        subtotalItens = arredondar2(subtotalItens);

        List<ItemFreteRequestDTO> itensFrete = requisicao.itens().stream()
                .map(i -> new ItemFreteRequestDTO(i.droneId(), i.quantidade()))
                .toList();
        CalculoFreteResponseDTO calculoFrete = freteService.calcular(new CalculoFreteRequestDTO(cepDestino, itensFrete));

        ModalidadeFrete modalidade = parseModalidade(requisicao.modalidadeFrete());
        OpcaoFreteResponseDTO opcaoFrete = freteService.selecionarModalidade(calculoFrete, modalidade);

        ResultadoAplicacaoCupom resultado = validarECalcularParaPedido(
                requisicao.codigo(),
                usuario,
                subtotalItens,
                calculoFrete,
                modalidade,
                false);

        double valorTotal = arredondar2(Math.max(0.0, subtotalItens - resultado.valorDesconto() + opcaoFrete.valor()));

        return new ValidarCupomResponseDTO(
                true,
                resultado.cupom().getCodigo(),
                resultado.cupom().getTipoDesconto().name(),
                resultado.cupom().getValorDesconto(),
                subtotalItens,
                opcaoFrete.valor(),
                resultado.valorFreteFinal(),
                resultado.valorDesconto(),
                valorTotal,
                modalidade.name(),
                opcaoFrete.prazoDiasUteis(),
                resultado.mensagem());
    }

    @Override
    @Transactional
    public ResultadoAplicacaoCupom validarECalcularParaPedido(
            String codigo,
            Usuario usuario,
            double subtotalItens,
            CalculoFreteResponseDTO calculoFrete,
            ModalidadeFrete modalidade,
            boolean bloquearComForUpdate) {
        if (codigo == null || codigo.isBlank()) {
            throw new ValidationException("Informe o código do cupom", "codigoCupom");
        }

        String codigoNormalizado = codigo.trim().toUpperCase(Locale.ROOT);
        Cupom cupom = (bloquearComForUpdate
                ? cupomRepository.findByCodigoForUpdate(codigoNormalizado)
                : cupomRepository.findByCodigoIgnoreCase(codigoNormalizado))
                .orElseThrow(() -> new ValidationException("Cupom não encontrado", "codigoCupom"));

        LocalDateTime agora = LocalDateTime.now();

        if (!cupom.isAtivo()) {
            throw new ValidationException("Este cupom está inativo no momento", "codigoCupom");
        }
        if (cupom.getDataInicio() != null && agora.isBefore(cupom.getDataInicio())) {
            throw new ValidationException("Este cupom ainda não entrou em vigência", "codigoCupom");
        }
        if (cupom.getDataFim() != null && agora.isAfter(cupom.getDataFim())) {
            throw new ValidationException("Este cupom expirou", "codigoCupom");
        }
        if (cupom.getLimiteUsosTotal() != null && cupom.getUsosAtuais() >= cupom.getLimiteUsosTotal()) {
            throw new ValidationException("Este cupom atingiu o limite máximo de utilizações", "codigoCupom");
        }
        if (cupom.getLimiteUsosPorCliente() != null && usuario != null && usuario.getId() != null) {
            long usosUsuario = cupomUsoRepository.countUsosAtivosPorCupomEUsuario(cupom.getId(), usuario.getId());
            if (usosUsuario >= cupom.getLimiteUsosPorCliente()) {
                throw new ValidationException(
                        "Você já atingiu o limite de usos permitido para este cupom",
                        "codigoCupom");
            }
        }
        if (cupom.getValorMinimoPedido() != null
                && BigDecimal.valueOf(subtotalItens).compareTo(cupom.getValorMinimoPedido()) < 0) {
            throw new ValidationException(
                    "Valor mínimo do pedido para este cupom é R$ " + formatarMoedaSimples(cupom.getValorMinimoPedido()),
                    "codigoCupom");
        }

        ModalidadeFrete modalidadeEfetiva = modalidade != null ? modalidade : ModalidadeFrete.ECONOMICO;
        OpcaoFreteResponseDTO opcaoEconomico = freteService.selecionarModalidade(calculoFrete, ModalidadeFrete.ECONOMICO);
        OpcaoFreteResponseDTO opcaoSelecionada = freteService.selecionarModalidade(calculoFrete, modalidadeEfetiva);

        double descontoBruto;
        double valorFreteFinalExibicao = opcaoSelecionada.valor();
        String mensagem;

        switch (cupom.getTipoDesconto()) {
            case PERCENTUAL -> {
                double pct = cupom.getValorDesconto() != null ? cupom.getValorDesconto().doubleValue() : 0.0;
                descontoBruto = subtotalItens * (pct / 100.0);
                if (cupom.getDescontoMaximo() != null) {
                    descontoBruto = Math.min(descontoBruto, cupom.getDescontoMaximo().doubleValue());
                }
                descontoBruto = Math.min(descontoBruto, subtotalItens);
                mensagem = "Cupom " + cupom.getCodigo() + " aplicado (" + stripZeros(cupom.getValorDesconto()) + "% de desconto)";
            }
            case VALOR_FIXO -> {
                double fixo = cupom.getValorDesconto() != null ? cupom.getValorDesconto().doubleValue() : 0.0;
                descontoBruto = Math.min(fixo, subtotalItens);
                mensagem = "Cupom " + cupom.getCodigo() + " aplicado (R$ " + formatarMoedaSimples(BigDecimal.valueOf(fixo)) + ")";
            }
            case FRETE_GRATIS -> {
                if (modalidadeEfetiva == ModalidadeFrete.ECONOMICO) {
                    if (opcaoEconomico.gratis() || opcaoEconomico.valor() <= 0.0) {
                        throw new ValidationException(
                                "Este pedido já possui frete econômico grátis automaticamente",
                                "codigoCupom");
                    }
                    descontoBruto = opcaoEconomico.valor();
                    valorFreteFinalExibicao = 0.0;
                    mensagem = "Cupom " + cupom.getCodigo() + " aplicado: Frete Econômico grátis!";
                } else {
                    double beneficioEconomico = opcaoEconomico.valorOriginal();
                    if (beneficioEconomico <= 0.0) {
                        throw new ValidationException(
                                "Não há valor de frete elegível para desconto com este cupom",
                                "codigoCupom");
                    }
                    descontoBruto = Math.min(beneficioEconomico, opcaoSelecionada.valor());
                    valorFreteFinalExibicao = arredondar2(Math.max(0.0, opcaoSelecionada.valor() - descontoBruto));
                    mensagem = "Cupom " + cupom.getCodigo() + " aplicado: desconto equivalente ao Frete Econômico!";
                }
            }
            default -> throw new ValidationException("Tipo de cupom não suportado", "codigoCupom");
        }

        double totalBruto = arredondar2(subtotalItens + opcaoSelecionada.valor());
        double limiteMaximoAsaas = arredondar2(Math.max(0.0, totalBruto - valorMinimoAsaas));
        double descontoFinal = arredondar2(Math.min(descontoBruto, limiteMaximoAsaas));

        if (descontoFinal <= 0.0) {
            throw new ValidationException(
                    "Não foi possível aplicar o cupom mantendo o valor mínimo de cobrança (R$ "
                            + formatarMoedaSimples(BigDecimal.valueOf(valorMinimoAsaas)) + ")",
                    "codigoCupom");
        }

        return new ResultadoAplicacaoCupom(cupom, descontoFinal, valorFreteFinalExibicao, mensagem);
    }

    @Override
    @Transactional
    public void registrarUsoNoPedido(
            Cupom cupom,
            Usuario usuario,
            Pedido pedido,
            double valorDescontoAplicado) {
        if (cupom == null || usuario == null || pedido == null) {
            return;
        }
        cupom.setUsosAtuais(cupom.getUsosAtuais() + 1);

        CupomUso uso = new CupomUso();
        uso.setCupom(cupom);
        uso.setUsuario(usuario);
        uso.setPedido(pedido);
        uso.setValorDescontoAplicado(BigDecimal.valueOf(valorDescontoAplicado).setScale(2, RoundingMode.HALF_UP));
        uso.setUsadoEm(LocalDateTime.now());
        uso.setEstornado(false);
        cupomUsoRepository.persist(uso);
    }

    @Override
    @Transactional
    public void estornarUsoPorPedido(Long pedidoId) {
        if (pedidoId == null) {
            return;
        }
        cupomUsoRepository.findAtivoByPedidoId(pedidoId).ifPresent(uso -> {
            Cupom cupomTravado = cupomRepository.findByIdForUpdate(uso.getCupom().getId());
            if (cupomTravado != null) {
                cupomTravado.setUsosAtuais(Math.max(0, cupomTravado.getUsosAtuais() - 1));
            }
            uso.setEstornado(true);
            uso.setEstornadoEm(LocalDateTime.now());
        });
    }

    private String resolverCepDestino(Usuario usuario, Long enderecoId, String cepDestinoInformado) {
        if (enderecoId != null) {
            Endereco endereco = usuario.getEnderecos().stream()
                    .filter(e -> Objects.equals(e.getId(), enderecoId))
                    .findFirst()
                    .orElseThrow(() -> new ValidationException(
                            "O endereço selecionado não pertence ao cliente",
                            "enderecoId"));
            return endereco.getCep();
        }
        if (cepDestinoInformado != null && !cepDestinoInformado.isBlank()) {
            return cepDestinoInformado;
        }
        return usuario.getEnderecos().stream()
                .filter(Endereco::isPrincipal)
                .findFirst()
                .map(Endereco::getCep)
                .orElseThrow(() -> new ValidationException(
                        "Informe o endereço ou CEP de entrega para validar o cupom",
                        "enderecoId"));
    }

    private void validarCupomCadastro(Cupom cupom, Long idAtual) {
        if (cupom == null) {
            throw new ValidationException("Dados do cupom são obrigatórios");
        }
        if (cupom.getCodigo() == null || cupom.getCodigo().isBlank()) {
            throw new ValidationException("O código do cupom é obrigatório", "codigo");
        }
        String codigo = cupom.getCodigo().trim().toUpperCase(Locale.ROOT);
        cupom.setCodigo(codigo);

        cupomRepository.findByCodigoIgnoreCase(codigo).ifPresent(existente -> {
            if (idAtual == null || !Objects.equals(existente.getId(), idAtual)) {
                throw new ValidationException("Já existe um cupom cadastrado com este código", "codigo");
            }
        });

        if (cupom.getTipoDesconto() == null) {
            throw new ValidationException("O tipo de desconto é obrigatório", "tipoDesconto");
        }

        if (cupom.getTipoDesconto() == TipoDescontoCupom.FRETE_GRATIS) {
            cupom.setValorDesconto(BigDecimal.ZERO);
            cupom.setDescontoMaximo(null);
        } else if (cupom.getTipoDesconto() == TipoDescontoCupom.PERCENTUAL) {
            if (cupom.getValorDesconto() == null
                    || cupom.getValorDesconto().compareTo(BigDecimal.ZERO) <= 0
                    || cupom.getValorDesconto().compareTo(BigDecimal.valueOf(100)) > 0) {
                throw new ValidationException(
                        "Percentual de desconto deve ser maior que 0 e no máximo 100%",
                        "valorDesconto");
            }
            if (cupom.getDescontoMaximo() != null && cupom.getDescontoMaximo().compareTo(BigDecimal.ZERO) <= 0) {
                throw new ValidationException("O desconto máximo deve ser maior que zero", "descontoMaximo");
            }
        } else if (cupom.getTipoDesconto() == TipoDescontoCupom.VALOR_FIXO) {
            if (cupom.getValorDesconto() == null || cupom.getValorDesconto().compareTo(BigDecimal.ZERO) <= 0) {
                throw new ValidationException("O valor fixo de desconto deve ser maior que zero", "valorDesconto");
            }
            cupom.setDescontoMaximo(null);
        }

        if (cupom.getValorMinimoPedido() != null && cupom.getValorMinimoPedido().compareTo(BigDecimal.ZERO) < 0) {
            throw new ValidationException("O valor mínimo do pedido não pode ser negativo", "valorMinimoPedido");
        }
        if (cupom.getDataInicio() == null || cupom.getDataFim() == null) {
            throw new ValidationException("Informe o período de vigência do cupom", "dataInicio");
        }
        if (!cupom.getDataFim().isAfter(cupom.getDataInicio())) {
            throw new ValidationException("A data de término deve ser posterior à data de início", "dataFim");
        }
        if (cupom.getLimiteUsosTotal() != null && cupom.getLimiteUsosTotal() < 1) {
            throw new ValidationException("O limite total de usos deve ser pelo menos 1", "limiteUsosTotal");
        }
        if (cupom.getLimiteUsosPorCliente() != null && cupom.getLimiteUsosPorCliente() < 1) {
            throw new ValidationException("O limite de usos por cliente deve ser pelo menos 1", "limiteUsosPorCliente");
        }
    }

    private ModalidadeFrete parseModalidade(String modalidade) {
        if (modalidade == null || modalidade.isBlank()) {
            return ModalidadeFrete.ECONOMICO;
        }
        try {
            return ModalidadeFrete.valueOf(modalidade.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new ValidationException("Modalidade de frete inválida", "modalidadeFrete");
        }
    }

    private static double arredondar2(double valor) {
        if (!Double.isFinite(valor)) {
            return 0.0;
        }
        return BigDecimal.valueOf(valor).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private static String stripZeros(BigDecimal valor) {
        if (valor == null) {
            return "0";
        }
        return valor.stripTrailingZeros().toPlainString();
    }

    private static String formatarMoedaSimples(BigDecimal valor) {
        if (valor == null) {
            return "0,00";
        }
        return String.format(Locale.of("pt", "BR"), "%,.2f", valor.doubleValue());
    }
}
