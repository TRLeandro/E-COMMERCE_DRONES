package drones.model.pedido;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import drones.model.cupom.Cupom;
import drones.model.usuario.Usuario;

@Entity
public class Pedido {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private LocalDateTime dataPedido;

    private double valorTotal;

    @Enumerated(EnumType.STRING)
    private StatusPedido statusPedido;

    @ManyToOne
    @JoinColumn(name = "usuario_id")
    private Usuario usuario;

    @OneToMany(
        mappedBy = "pedido",
        cascade = CascadeType.ALL,
        orphanRemoval = true
    )
    private List<ItemPedido> itens = new ArrayList<>();

    @OneToMany(mappedBy = "pedido", cascade = CascadeType.ALL)
    @OrderBy("id DESC")
    private List<Pagamento> pagamentos = new ArrayList<>();

    private String ruaEntrega;
    private String bairroEntrega;
    private String cidadeEntrega;
    private String estadoEntrega;
    private String cepEntrega;

    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean estoqueEstornado = false;

    private LocalDateTime expiraEm;

    @Column(length = 120)
    private String codigoRastreio;

    private LocalDateTime enviadoEm;
    private LocalDateTime entregueEm;

    @Column(name = "subtotal_itens", nullable = false, columnDefinition = "double precision default 0")
    private double subtotalItens;

    @Column(name = "valor_desconto", nullable = false, columnDefinition = "double precision default 0")
    private double valorDesconto;

    @Column(name = "cupom_codigo", length = 40)
    private String cupomCodigo;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cupom_id")
    private Cupom cupom;

    @Enumerated(EnumType.STRING)
    @Column(name = "modalidade_frete", length = 20)
    private ModalidadeFrete modalidadeFrete;

    @Column(name = "valor_frete", nullable = false, columnDefinition = "double precision default 0")
    private double valorFrete;

    @Column(name = "prazo_entrega_dias")
    private Integer prazoEntregaDias;

    public LocalDateTime getDataPedido() {
        return dataPedido;
    }

    public void setDataPedido(LocalDateTime dataPedido) {
        this.dataPedido = dataPedido;
    }

    public double getValorTotal() {
        return valorTotal;
    }

    public void setValorTotal(double valorTotal) {
        this.valorTotal = valorTotal;
    }

    public StatusPedido getStatusPedido() {
        return statusPedido;
    }

    public void setStatusPedido(StatusPedido statusPedido) {
        this.statusPedido = statusPedido;
    }

    public Usuario getUsuario() {
        return usuario;
    }

    public void setUsuario(Usuario usuario) {
        this.usuario = usuario;
    }

    public List<ItemPedido> getItens() {
        return itens;
    }

    public void setItens(List<ItemPedido> itens) {
        this.itens = itens;
    }

    public Long getId() {
        return id;
    }

    public void calcularValorTotal() {
        BigDecimal subtotal = BigDecimal.ZERO;
        if (itens != null) {
            for (ItemPedido item : itens) {
                subtotal = subtotal.add(BigDecimal.valueOf(item.getSubtotal()));
            }
        }
        subtotal = subtotal.setScale(2, RoundingMode.HALF_UP);
        this.subtotalItens = subtotal.doubleValue();

        BigDecimal desconto = BigDecimal.valueOf(Math.max(0.0, this.valorDesconto)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal frete = BigDecimal.valueOf(Math.max(0.0, this.valorFrete)).setScale(2, RoundingMode.HALF_UP);
        BigDecimal total = subtotal.subtract(desconto).add(frete);
        if (total.compareTo(BigDecimal.ZERO) < 0) {
            total = BigDecimal.ZERO;
        }
        this.valorTotal = total.setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    public String getRuaEntrega() {
        return ruaEntrega;
    }

    public void setRuaEntrega(String ruaEntrega) {
        this.ruaEntrega = ruaEntrega;
    }

    public String getBairroEntrega() {
        return bairroEntrega;
    }

    public void setBairroEntrega(String bairroEntrega) {
        this.bairroEntrega = bairroEntrega;
    }

    public String getCidadeEntrega() {
        return cidadeEntrega;
    }

    public void setCidadeEntrega(String cidadeEntrega) {
        this.cidadeEntrega = cidadeEntrega;
    }

    public String getEstadoEntrega() {
        return estadoEntrega;
    }

    public void setEstadoEntrega(String estadoEntrega) {
        this.estadoEntrega = estadoEntrega;
    }

    public String getCepEntrega() {
        return cepEntrega;
    }

    public void setCepEntrega(String cepEntrega) {
        this.cepEntrega = cepEntrega;
    }

    public boolean isEstoqueEstornado() {
        return estoqueEstornado;
    }

    public void setEstoqueEstornado(boolean estoqueEstornado) {
        this.estoqueEstornado = estoqueEstornado;
    }

    public List<Pagamento> getPagamentos() {
        return pagamentos;
    }

    public void setPagamentos(List<Pagamento> pagamentos) {
        this.pagamentos = pagamentos;
    }

    public Pagamento getUltimoPagamento() {
        if (pagamentos == null || pagamentos.isEmpty()) {
            return null;
        }
        return pagamentos.get(0);
    }

    public LocalDateTime getExpiraEm() {
        return expiraEm;
    }

    public void setExpiraEm(LocalDateTime expiraEm) {
        this.expiraEm = expiraEm;
    }

    public String getCodigoRastreio() {
        return codigoRastreio;
    }

    public void setCodigoRastreio(String codigoRastreio) {
        this.codigoRastreio = codigoRastreio;
    }

    public LocalDateTime getEnviadoEm() {
        return enviadoEm;
    }

    public void setEnviadoEm(LocalDateTime enviadoEm) {
        this.enviadoEm = enviadoEm;
    }

    public LocalDateTime getEntregueEm() {
        return entregueEm;
    }

    public void setEntregueEm(LocalDateTime entregueEm) {
        this.entregueEm = entregueEm;
    }

    public double getSubtotalItens() {
        return subtotalItens;
    }

    public void setSubtotalItens(double subtotalItens) {
        this.subtotalItens = subtotalItens;
    }

    public double getValorDesconto() {
        return valorDesconto;
    }

    public void setValorDesconto(double valorDesconto) {
        this.valorDesconto = valorDesconto;
    }

    public String getCupomCodigo() {
        return cupomCodigo;
    }

    public void setCupomCodigo(String cupomCodigo) {
        this.cupomCodigo = cupomCodigo;
    }

    public Cupom getCupom() {
        return cupom;
    }

    public void setCupom(Cupom cupom) {
        this.cupom = cupom;
    }

    public ModalidadeFrete getModalidadeFrete() {
        return modalidadeFrete;
    }

    public void setModalidadeFrete(ModalidadeFrete modalidadeFrete) {
        this.modalidadeFrete = modalidadeFrete;
    }

    public double getValorFrete() {
        return valorFrete;
    }

    public void setValorFrete(double valorFrete) {
        this.valorFrete = valorFrete;
    }

    public Integer getPrazoEntregaDias() {
        return prazoEntregaDias;
    }

    public void setPrazoEntregaDias(Integer prazoEntregaDias) {
        this.prazoEntregaDias = prazoEntregaDias;
    }
    
}