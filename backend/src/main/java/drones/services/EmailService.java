package drones.services;

import java.text.NumberFormat;
import java.util.List;
import java.util.Locale;

import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;

import drones.messaging.dto.EmailNotificacaoMessage;
import drones.messaging.dto.ItemEmailDTO;
import drones.repository.EventoProcessadoRepository;
import io.quarkus.mailer.Mail;
import io.quarkus.mailer.Mailer;
import io.quarkus.qute.Location;
import io.quarkus.qute.Template;
import io.quarkus.qute.TemplateInstance;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;

/**
 * Renderiza templates HTML Qute e envia e-mails transacionais com controle de idempotência.
 */
@ApplicationScoped
public class EmailService {

    private static final Logger LOG = Logger.getLogger(EmailService.class);
    private static final String FILA_EMAIL = "notificacoes.email";
    private static final Locale LOCALE_PT_BR = Locale.of("pt", "BR");

    public record ItemFormatado(String nomeDrone, int quantidade, String precoUnitario, String subtotal) {
    }

    private record EmailRenderizado(String assunto, String html, String textoPlano) {
    }

    @Inject
    Mailer mailer;

    @Inject
    EventoProcessadoRepository eventoProcessadoRepository;

    @ConfigProperty(name = "app.frontend.url", defaultValue = "http://localhost:4200")
    String frontendUrl;

    @Inject
    @Location("emails/pedido-recebido")
    Template pedidoRecebidoTemplate;

    @Inject
    @Location("emails/pedido-confirmado")
    Template pedidoConfirmadoTemplate;

    @Inject
    @Location("emails/pagamento-recusado")
    Template pagamentoRecusadoTemplate;

    @Inject
    @Location("emails/pedido-enviado")
    Template pedidoEnviadoTemplate;

    @Inject
    @Location("emails/pedido-entregue")
    Template pedidoEntregueTemplate;

    @Inject
    @Location("emails/pedido-cancelado")
    Template pedidoCanceladoTemplate;

    @Inject
    @Location("emails/recuperacao-senha")
    Template recuperacaoSenhaTemplate;

    public void enviarEmailRecuperacao(String destinatario, String token) {
        enviarNotificacao(EmailNotificacaoMessage.recuperacaoSenha(
                destinatario,
                null,
                token,
                frontendUrl + "/resetar-senha"));
    }

    @Transactional
    public boolean processarNotificacaoIdempotente(EmailNotificacaoMessage mensagem) {
        if (mensagem == null || mensagem.tipo() == null
                || mensagem.destinatario() == null || mensagem.destinatario().isBlank()) {
            throw new IllegalArgumentException("Mensagem de notificação por e-mail inválida");
        }

        if (eventoProcessadoRepository.jaProcessado(mensagem.eventoId())) {
            LOG.infof("Notificação de e-mail ignorada por idempotência (eventoId=%s, tipo=%s)",
                    mensagem.eventoId(), mensagem.tipo());
            return false;
        }

        enviarNotificacao(mensagem);
        eventoProcessadoRepository.registrar(mensagem.eventoId(), FILA_EMAIL);
        LOG.infof("E-mail transacional enviado (eventoId=%s, tipo=%s, pedidoId=%s)",
                mensagem.eventoId(), mensagem.tipo(), mensagem.pedidoId());
        return true;
    }

    public void enviarNotificacao(EmailNotificacaoMessage mensagem) {
        if (mensagem == null || mensagem.tipo() == null
                || mensagem.destinatario() == null || mensagem.destinatario().isBlank()) {
            throw new IllegalArgumentException("Mensagem de e-mail inválida");
        }

        EmailRenderizado renderizado = renderizar(mensagem);
        mailer.send(
                Mail.withHtml(mensagem.destinatario(), renderizado.assunto(), renderizado.html())
                        .setText(renderizado.textoPlano()));
    }

    private EmailRenderizado renderizar(EmailNotificacaoMessage m) {
        String saudacao = textoOuPadrao(m.nomeDestinatario(), "piloto");
        String linkPadrao = m.linkAcao() != null && !m.linkAcao().isBlank()
                ? m.linkAcao()
                : frontendUrl + "/minha-conta";
        List<ItemFormatado> itens = formatarItens(m.itens());
        String valorFormatado = formatarMoeda(m.valorTotal());
        String pedidoIdTexto = m.pedidoId() != null ? String.valueOf(m.pedidoId()) : "-";

        return switch (m.tipo()) {
            case PEDIDO_RECEBIDO -> {
                String assunto = "Skyline Drones — Pedido #" + pedidoIdTexto + " recebido";
                String prazo = textoOuNulo(m.prazoPagamento());
                String metodo = textoOuPadrao(m.metodoPagamento(), "PIX / Cartão");
                String html = baseInstance(pedidoRecebidoTemplate, assunto, saudacao, "Acompanhar pedido", linkPadrao)
                        .data("pedidoId", m.pedidoId())
                        .data("metodoPagamento", metodo)
                        .data("prazoPagamento", prazo)
                        .data("itens", itens)
                        .data("subtotalItensFormatado", formatarMoedaSePositivo(m.subtotalItens()))
                        .data("valorDescontoFormatado", formatarMoedaSePositivo(m.valorDesconto()))
                        .data("cupomCodigo", textoOuNulo(m.cupomCodigo()))
                        .data("valorFreteFormatado", formatarFreteEmail(m.valorFrete(), m.modalidadeFrete()))
                        .data("rotuloFrete", formatarRotuloFrete(m.modalidadeFrete(), m.prazoEntregaDias()))
                        .data("valorTotalFormatado", valorFormatado != null ? valorFormatado : formatarMoeda(0.0))
                        .data("enderecoResumo", textoOuNulo(m.enderecoResumo()))
                        .render();
                String texto = "Olá, %s. Recebemos o pedido #%s (%s) no valor de %s. Acompanhe em: %s"
                        .formatted(saudacao, pedidoIdTexto, metodo,
                                valorFormatado != null ? valorFormatado : "R$ 0,00", linkPadrao);
                yield new EmailRenderizado(assunto, html, texto);
            }
            case PEDIDO_CONFIRMADO -> {
                String assunto = "Skyline Drones — Pagamento do pedido #" + pedidoIdTexto + " confirmado";
                String metodo = textoOuPadrao(m.metodoPagamento(), "pagamento online");
                String html = baseInstance(pedidoConfirmadoTemplate, assunto, saudacao, "Ver meu pedido", linkPadrao)
                        .data("pedidoId", m.pedidoId())
                        .data("metodoPagamento", metodo)
                        .data("itens", itens)
                        .data("subtotalItensFormatado", formatarMoedaSePositivo(m.subtotalItens()))
                        .data("valorDescontoFormatado", formatarMoedaSePositivo(m.valorDesconto()))
                        .data("cupomCodigo", textoOuNulo(m.cupomCodigo()))
                        .data("valorFreteFormatado", formatarFreteEmail(m.valorFrete(), m.modalidadeFrete()))
                        .data("rotuloFrete", formatarRotuloFrete(m.modalidadeFrete(), m.prazoEntregaDias()))
                        .data("valorTotalFormatado", valorFormatado != null ? valorFormatado : formatarMoeda(0.0))
                        .data("enderecoResumo", textoOuNulo(m.enderecoResumo()))
                        .render();
                String texto = "Olá, %s. O pagamento do pedido #%s (%s) no valor de %s foi aprovado. Acompanhe em: %s"
                        .formatted(saudacao, pedidoIdTexto, metodo,
                                valorFormatado != null ? valorFormatado : "R$ 0,00", linkPadrao);
                yield new EmailRenderizado(assunto, html, texto);
            }
            case PAGAMENTO_RECUSADO -> {
                String assunto = "Skyline Drones — Pagamento recusado no pedido #" + pedidoIdTexto;
                String metodo = textoOuPadrao(m.metodoPagamento(), "pagamento selecionado");
                String prazo = textoOuPadrao(m.prazoPagamento(), "24 horas");
                String html = baseInstance(pagamentoRecusadoTemplate, assunto, saudacao, "Tentar pagar novamente", linkPadrao)
                        .data("pedidoId", m.pedidoId())
                        .data("metodoPagamento", metodo)
                        .data("valorTotalFormatado", valorFormatado != null ? valorFormatado : formatarMoeda(0.0))
                        .data("motivo", textoOuNulo(m.motivo()))
                        .data("prazoPagamento", prazo)
                        .render();
                String texto = "Olá, %s. O pagamento do pedido #%s (%s) não foi aprovado. Você tem até %s para tentar novamente em: %s"
                        .formatted(saudacao, pedidoIdTexto, metodo, prazo, linkPadrao);
                yield new EmailRenderizado(assunto, html, texto);
            }
            case PEDIDO_ENVIADO -> {
                String assunto = "Skyline Drones — Pedido #" + pedidoIdTexto + " enviado";
                String html = baseInstance(pedidoEnviadoTemplate, assunto, saudacao, "Acompanhar entrega", linkPadrao)
                        .data("pedidoId", m.pedidoId())
                        .data("codigoRastreio", textoOuNulo(m.codigoRastreio()))
                        .data("enderecoResumo", textoOuNulo(m.enderecoResumo()))
                        .render();
                String rastreioMsg = m.codigoRastreio() != null && !m.codigoRastreio().isBlank()
                        ? " Código de rastreio: " + m.codigoRastreio() + "."
                        : "";
                String texto = "Olá, %s. Seu pedido #%s foi enviado.%s Acompanhe em: %s"
                        .formatted(saudacao, pedidoIdTexto, rastreioMsg, linkPadrao);
                yield new EmailRenderizado(assunto, html, texto);
            }
            case PEDIDO_ENTREGUE -> {
                String assunto = "Skyline Drones — Pedido #" + pedidoIdTexto + " entregue";
                String html = baseInstance(pedidoEntregueTemplate, assunto, saudacao, "Avaliar drone na loja", linkPadrao)
                        .data("pedidoId", m.pedidoId())
                        .data("enderecoResumo", textoOuNulo(m.enderecoResumo()))
                        .render();
                String texto = "Olá, %s. Seu pedido #%s foi entregue. Avalie sua experiência em: %s"
                        .formatted(saudacao, pedidoIdTexto, linkPadrao);
                yield new EmailRenderizado(assunto, html, texto);
            }
            case PEDIDO_CANCELADO -> {
                String assunto = "Skyline Drones — Pedido #" + pedidoIdTexto + " cancelado";
                String html = baseInstance(pedidoCanceladoTemplate, assunto, saudacao, "Explorar catálogo", linkPadrao)
                        .data("pedidoId", m.pedidoId())
                        .data("valorTotalFormatado", valorFormatado)
                        .data("motivo", textoOuNulo(m.motivo()))
                        .render();
                String motivoMsg = m.motivo() != null && !m.motivo().isBlank()
                        ? " Motivo: " + m.motivo() + "."
                        : "";
                String texto = "Olá, %s. O pedido #%s foi cancelado.%s"
                        .formatted(saudacao, pedidoIdTexto, motivoMsg);
                yield new EmailRenderizado(assunto, html, texto);
            }
            case RECUPERACAO_SENHA -> {
                String assunto = "Skyline Drones — Recuperação de senha";
                String token = textoOuPadrao(m.tokenRecuperacao(), "");
                String html = baseInstance(recuperacaoSenhaTemplate, assunto, saudacao, "Redefinir senha", linkPadrao)
                        .data("tokenRecuperacao", token)
                        .render();
                String texto = "Olá, %s. Utilize este código para redefinir sua senha (válido por 5 minutos): %s. Acesse: %s"
                        .formatted(saudacao, token, linkPadrao);
                yield new EmailRenderizado(assunto, html, texto);
            }
        };
    }

    private TemplateInstance baseInstance(
            Template template,
            String assunto,
            String saudacao,
            String ctaTexto,
            String ctaUrl) {
        return template
                .data("assunto", assunto)
                .data("saudacao", saudacao)
                .data("ctaTexto", ctaTexto)
                .data("ctaUrl", ctaUrl);
    }

    private List<ItemFormatado> formatarItens(List<ItemEmailDTO> itens) {
        if (itens == null || itens.isEmpty()) {
            return List.of();
        }
        return itens.stream()
                .map(item -> new ItemFormatado(
                        textoOuPadrao(item.nomeDrone(), "Drone"),
                        item.quantidade(),
                        formatarMoeda(item.precoUnitario()),
                        formatarMoeda(item.subtotal())))
                .toList();
    }

    private String formatarMoeda(Double valor) {
        if (valor == null) {
            return null;
        }
        return NumberFormat.getCurrencyInstance(LOCALE_PT_BR).format(valor);
    }

    private String formatarMoedaSePositivo(Double valor) {
        if (valor == null || valor <= 0.0) {
            return null;
        }
        return formatarMoeda(valor);
    }

    private String formatarFreteEmail(Double valorFrete, String modalidade) {
        if (valorFrete == null) {
            return null;
        }
        if (valorFrete <= 0.0 && modalidade != null && !modalidade.isBlank()) {
            return "Grátis";
        }
        if (valorFrete <= 0.0) {
            return null;
        }
        return formatarMoeda(valorFrete);
    }

    private String formatarRotuloFrete(String modalidade, Integer prazoDias) {
        String nome = "EXPRESSO".equalsIgnoreCase(modalidade) ? "Frete Expresso" : "Frete Econômico";
        if (prazoDias != null && prazoDias > 0) {
            return nome + " (" + prazoDias + (prazoDias == 1 ? " dia útil)" : " dias úteis)");
        }
        return nome;
    }

    private String textoOuPadrao(String valor, String padrao) {
        return valor != null && !valor.isBlank() ? valor.trim() : padrao;
    }

    private String textoOuNulo(String valor) {
        return valor != null && !valor.isBlank() ? valor.trim() : null;
    }
}
