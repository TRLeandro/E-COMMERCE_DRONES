package drones.services;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import drones.messaging.dto.EmailNotificacaoMessage;
import drones.messaging.dto.ItemEmailDTO;
import io.quarkus.mailer.MockMailbox;
import io.quarkus.test.junit.QuarkusTest;
import io.vertx.ext.mail.MailMessage;
import jakarta.inject.Inject;

@QuarkusTest
class EmailServiceTest {

    @Inject
    EmailService emailService;

    @Inject
    MockMailbox mailbox;

    @BeforeEach
    void limparCaixa() {
        mailbox.clear();
    }

    @Test
    void deveRenderizarEEnviarTemplatePedidoRecebido() {
        String destinatario = "piloto1@skylinedrones.test";
        EmailNotificacaoMessage msg = EmailNotificacaoMessage.pedidoRecebido(
                destinatario,
                "Ana Silva",
                101L,
                6499.00,
                "PIX",
                "Rua das Acácias, Centro — Palmas/TO (CEP 77000-000)",
                List.of(new ItemEmailDTO("DJI Air 3", 1, 6499.00, 6499.00)),
                "24 horas",
                "http://localhost:4200/minha-conta");

        emailService.enviarNotificacao(msg);

        List<MailMessage> enviados = mailbox.getMailMessagesSentTo(destinatario);
        assertEquals(1, enviados.size());
        MailMessage mail = enviados.get(0);
        assertTrue(mail.getSubject().contains("#101"));
        assertTrue(mail.getHtml().contains("SKYLINE"));
        assertTrue(mail.getHtml().contains("Ana Silva"));
        assertTrue(mail.getHtml().contains("DJI Air 3"));
        assertTrue(mail.getHtml().contains("24 horas"));
        assertTrue(mail.getHtml().contains("6.499,00"));
        assertNotNull(mail.getText());
        assertFalse(mail.getText().isBlank());
    }

    @Test
    void deveRenderizarEEnviarTemplatePedidoConfirmado() {
        String destinatario = "piloto2@skylinedrones.test";
        emailService.enviarNotificacao(EmailNotificacaoMessage.pedidoConfirmado(
                destinatario,
                "Carlos Souza",
                102L,
                10899.00,
                "Cartão de Crédito",
                "Av. Teotônio Segurado — Palmas/TO",
                List.of(new ItemEmailDTO("DJI Mavic 3", 1, 10899.00, 10899.00)),
                "http://localhost:4200/minha-conta"));

        MailMessage mail = mailbox.getMailMessagesSentTo(destinatario).get(0);
        assertTrue(mail.getSubject().contains("confirmado"));
        assertTrue(mail.getHtml().contains("Pagamento confirmado"));
        assertTrue(mail.getHtml().contains("DJI Mavic 3"));
        assertTrue(mail.getHtml().contains("10.899,00"));
    }

    @Test
    void deveRenderizarEEnviarTemplatePagamentoRecusadoComPrazo24h() {
        String destinatario = "piloto3@skylinedrones.test";
        emailService.enviarNotificacao(EmailNotificacaoMessage.pagamentoRecusado(
                destinatario,
                "Marina Lima",
                103L,
                5200.00,
                "Cartão de Crédito",
                "Saldo insuficiente",
                "24 horas",
                "http://localhost:4200/minha-conta"));

        MailMessage mail = mailbox.getMailMessagesSentTo(destinatario).get(0);
        assertTrue(mail.getSubject().contains("recusado"));
        assertTrue(mail.getHtml().contains("Saldo insuficiente"));
        assertTrue(mail.getHtml().contains("24 horas"));
        assertTrue(mail.getHtml().contains("Tentar pagar novamente"));
    }

    @Test
    void deveRenderizarTemplatePedidoEnviadoComESemRastreio() {
        String comRastreio = "piloto4@skylinedrones.test";
        emailService.enviarNotificacao(EmailNotificacaoMessage.pedidoEnviado(
                comRastreio,
                "Lucas Alves",
                104L,
                "Quadra 104 Sul — Palmas/TO",
                "BR123456789SKY",
                "http://localhost:4200/minha-conta"));

        MailMessage mailComRastreio = mailbox.getMailMessagesSentTo(comRastreio).get(0);
        assertTrue(mailComRastreio.getSubject().contains("enviado"));
        assertTrue(mailComRastreio.getHtml().contains("BR123456789SKY"));

        String semRastreio = "piloto5@skylinedrones.test";
        emailService.enviarNotificacao(EmailNotificacaoMessage.pedidoEnviado(
                semRastreio,
                "Lucas Alves",
                105L,
                "Quadra 104 Sul — Palmas/TO",
                null,
                "http://localhost:4200/minha-conta"));

        MailMessage mailSemRastreio = mailbox.getMailMessagesSentTo(semRastreio).get(0);
        assertTrue(mailSemRastreio.getHtml().contains("#105"));
        assertFalse(mailSemRastreio.getHtml().contains("Código de rastreio"));
    }

    @Test
    void deveRenderizarEEnviarTemplatePedidoEntregue() {
        String destinatario = "piloto6@skylinedrones.test";
        emailService.enviarNotificacao(EmailNotificacaoMessage.pedidoEntregue(
                destinatario,
                "Fernanda Costa",
                106L,
                "Rua 10 — Goiânia/GO",
                "http://localhost:4200/minha-conta"));

        MailMessage mail = mailbox.getMailMessagesSentTo(destinatario).get(0);
        assertTrue(mail.getSubject().contains("entregue"));
        assertTrue(mail.getHtml().contains("#106"));
        assertTrue(mail.getHtml().contains("Avaliar drone na loja"));
    }

    @Test
    void deveRenderizarEEnviarTemplatePedidoCancelado() {
        String destinatario = "piloto7@skylinedrones.test";
        emailService.enviarNotificacao(EmailNotificacaoMessage.pedidoCancelado(
                destinatario,
                "Rafael Nunes",
                107L,
                3200.00,
                "Prazo de 24 horas expirado",
                "http://localhost:4200/catalogo"));

        MailMessage mail = mailbox.getMailMessagesSentTo(destinatario).get(0);
        assertTrue(mail.getSubject().contains("cancelado"));
        assertTrue(mail.getHtml().contains("Prazo de 24 horas expirado"));
        assertTrue(mail.getHtml().contains("3.200,00"));
    }

    @Test
    void deveRenderizarEEnviarTemplateRecuperacaoSenha() {
        String destinatario = "piloto8@skylinedrones.test";
        emailService.enviarEmailRecuperacao(destinatario, "TOKEN-RESET-ABC-999");

        MailMessage mail = mailbox.getMailMessagesSentTo(destinatario).get(0);
        assertTrue(mail.getSubject().contains("Recuperação de senha"));
        assertTrue(mail.getHtml().contains("TOKEN-RESET-ABC-999"));
        assertTrue(mail.getText().contains("TOKEN-RESET-ABC-999"));
    }
}
