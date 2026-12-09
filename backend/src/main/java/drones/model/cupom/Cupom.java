package drones.model.cupom;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Locale;

@Entity
@Table(name = "cupom")
public class Cupom {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "codigo", nullable = false, unique = true, length = 40)
    private String codigo;

    @Column(name = "descricao", length = 255)
    private String descricao;

    @Enumerated(EnumType.STRING)
    @Column(name = "tipo_desconto", nullable = false, length = 20)
    private TipoDescontoCupom tipoDesconto;

    @Column(name = "valor_desconto", nullable = false, precision = 12, scale = 2)
    private BigDecimal valorDesconto = BigDecimal.ZERO;

    @Column(name = "valor_minimo_pedido", precision = 12, scale = 2)
    private BigDecimal valorMinimoPedido;

    @Column(name = "desconto_maximo", precision = 12, scale = 2)
    private BigDecimal descontoMaximo;

    @Column(name = "data_inicio", nullable = false)
    private LocalDateTime dataInicio;

    @Column(name = "data_fim", nullable = false)
    private LocalDateTime dataFim;

    @Column(name = "limite_usos_total")
    private Integer limiteUsosTotal;

    @Column(name = "usos_atuais", nullable = false)
    private int usosAtuais = 0;

    @Column(name = "limite_usos_por_cliente")
    private Integer limiteUsosPorCliente;

    @Column(name = "ativo", nullable = false)
    private boolean ativo = true;

    @Version
    @Column(name = "versao", nullable = false)
    private Long versao = 0L;

    @PrePersist
    @PreUpdate
    void normalizarCodigo() {
        if (this.codigo != null) {
            this.codigo = this.codigo.trim().toUpperCase(Locale.ROOT);
        }
        if (this.valorDesconto == null) {
            this.valorDesconto = BigDecimal.ZERO;
        }
    }

    public Long getId() {
        return id;
    }

    public String getCodigo() {
        return codigo;
    }

    public void setCodigo(String codigo) {
        this.codigo = codigo != null ? codigo.trim().toUpperCase(Locale.ROOT) : null;
    }

    public String getDescricao() {
        return descricao;
    }

    public void setDescricao(String descricao) {
        this.descricao = descricao;
    }

    public TipoDescontoCupom getTipoDesconto() {
        return tipoDesconto;
    }

    public void setTipoDesconto(TipoDescontoCupom tipoDesconto) {
        this.tipoDesconto = tipoDesconto;
    }

    public BigDecimal getValorDesconto() {
        return valorDesconto;
    }

    public void setValorDesconto(BigDecimal valorDesconto) {
        this.valorDesconto = valorDesconto;
    }

    public BigDecimal getValorMinimoPedido() {
        return valorMinimoPedido;
    }

    public void setValorMinimoPedido(BigDecimal valorMinimoPedido) {
        this.valorMinimoPedido = valorMinimoPedido;
    }

    public BigDecimal getDescontoMaximo() {
        return descontoMaximo;
    }

    public void setDescontoMaximo(BigDecimal descontoMaximo) {
        this.descontoMaximo = descontoMaximo;
    }

    public LocalDateTime getDataInicio() {
        return dataInicio;
    }

    public void setDataInicio(LocalDateTime dataInicio) {
        this.dataInicio = dataInicio;
    }

    public LocalDateTime getDataFim() {
        return dataFim;
    }

    public void setDataFim(LocalDateTime dataFim) {
        this.dataFim = dataFim;
    }

    public Integer getLimiteUsosTotal() {
        return limiteUsosTotal;
    }

    public void setLimiteUsosTotal(Integer limiteUsosTotal) {
        this.limiteUsosTotal = limiteUsosTotal;
    }

    public int getUsosAtuais() {
        return usosAtuais;
    }

    public void setUsosAtuais(int usosAtuais) {
        this.usosAtuais = usosAtuais;
    }

    public Integer getLimiteUsosPorCliente() {
        return limiteUsosPorCliente;
    }

    public void setLimiteUsosPorCliente(Integer limiteUsosPorCliente) {
        this.limiteUsosPorCliente = limiteUsosPorCliente;
    }

    public boolean isAtivo() {
        return ativo;
    }

    public void setAtivo(boolean ativo) {
        this.ativo = ativo;
    }

    public Long getVersao() {
        return versao;
    }

    public void setVersao(Long versao) {
        this.versao = versao;
    }
}
