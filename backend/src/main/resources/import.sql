-- ==============================================================================
-- CARGA INICIAL DE DADOS (import.sql) - E-COMMERCE DE DRONES
-- ==============================================================================

-- 1. Estados
INSERT INTO estado (id, nome) VALUES (1, 'Tocantins');
INSERT INTO estado (id, nome) VALUES (2, 'São Paulo');
INSERT INTO estado (id, nome) VALUES (3, 'Rio de Janeiro');
ALTER SEQUENCE estado_id_seq RESTART WITH 4;

-- 2. Cidades
INSERT INTO cidade (id, nome, estado_id) VALUES (1, 'Palmas', 1);
INSERT INTO cidade (id, nome, estado_id) VALUES (2, 'São Paulo', 2);
INSERT INTO cidade (id, nome, estado_id) VALUES (3, 'Campinas', 2);
INSERT INTO cidade (id, nome, estado_id) VALUES (4, 'Rio de Janeiro', 3);
ALTER SEQUENCE cidade_id_seq RESTART WITH 5;

-- 3. Telefones
INSERT INTO telefone (id, numero) VALUES (1, '(63) 3215-1000');
INSERT INTO telefone (id, numero) VALUES (2, '(11) 3456-7890');
ALTER SEQUENCE telefone_id_seq RESTART WITH 3;

-- 4. Usuários (senhas gerenciadas exclusivamente no Keycloak)
INSERT INTO usuario (id, keycloak_id, login, email, perfil, nomecompleto, cpf, telefone, ativo)
VALUES (
    1,
    '11111111-1111-4111-8111-111111111111',
    'rhuan',
    'rhuan@example.com',
    'ADMIN',
    'Rhuan Administrador',
    '111.222.333-44',
    '(63) 99111-2222',
    true
);

INSERT INTO usuario (id, keycloak_id, login, email, perfil, nomecompleto, cpf, telefone, ativo)
VALUES (
    2,
    '22222222-2222-4222-8222-222222222222',
    'cliente',
    'cliente@example.com',
    'CLIENTE',
    'Lucas Silva',
    '555.666.777-88',
    '(63) 98444-5555',
    true
);
ALTER SEQUENCE usuario_id_seq RESTART WITH 3;

-- 5. Endereços
INSERT INTO endereco (id, rua, bairro, cep, cidade_id, isprincipal, usuario_id)
VALUES (1, 'Avenida JK, 150', 'Plano Diretor Sul', '77001-000', 1, true, NULL);

INSERT INTO endereco (id, rua, bairro, cep, cidade_id, isprincipal, usuario_id)
VALUES (2, 'Avenida Paulista, 1000', 'Bela Vista', '01310-100', 2, true, NULL);

INSERT INTO endereco (id, rua, bairro, cep, cidade_id, isprincipal, usuario_id)
VALUES (3, 'Quadra 104 Sul, Rua SE 5, Lote 25', 'Plano Diretor Sul', '77020-018', 1, true, 2);
ALTER SEQUENCE endereco_id_seq RESTART WITH 4;

-- Atualizar endereço principal do usuário cliente
UPDATE usuario SET enderecoprincipalid = 3 WHERE id = 2;

-- 6. Fornecedores
INSERT INTO fornecedor (id, nome, cnpj, email, telefone, ativo, endereco_id)
VALUES (1, 'FlyTech Distribuidora de Drones', '11.222.333/0001-81', 'contato@flytech.com.br', '(63) 3215-1000', true, 1);

INSERT INTO fornecedor (id, nome, cnpj, email, telefone, ativo, endereco_id)
VALUES (2, 'AeroBrasil Tecnologia', '22.333.444/0001-81', 'contato@aerobrasil.com.br', '(11) 3456-7890', true, 2);
ALTER SEQUENCE fornecedor_id_seq RESTART WITH 3;

-- 7. Marcas
INSERT INTO marca (id, nome) VALUES (1, 'DJI');
INSERT INTO marca (id, nome) VALUES (2, 'Autel Robotics');
INSERT INTO marca (id, nome) VALUES (3, 'Hasselblad');
INSERT INTO marca (id, nome) VALUES (4, 'Ryze');
ALTER SEQUENCE marca_id_seq RESTART WITH 5;

-- 8. Modelos
INSERT INTO modelo (id, nome, marca_id) VALUES (1, 'DJI 4K HDR Mini', 1);
INSERT INTO modelo (id, nome, marca_id) VALUES (2, 'Dual Camera 4K Wide + Tele', 1);
INSERT INTO modelo (id, nome, marca_id) VALUES (3, 'Autel 6K Super-Resolution', 2);
INSERT INTO modelo (id, nome, marca_id) VALUES (4, 'Hasselblad 4/3 CMOS Tri-Camera', 3);
INSERT INTO modelo (id, nome, marca_id) VALUES (5, 'Mini 4 Pro Fly More', 1);
INSERT INTO modelo (id, nome, marca_id) VALUES (6, 'Air 3 Fly More Combo', 1);
INSERT INTO modelo (id, nome, marca_id) VALUES (7, 'EVO Lite+ Premium', 2);
INSERT INTO modelo (id, nome, marca_id) VALUES (8, 'Mavic 3 Pro Cine', 1);
INSERT INTO modelo (id, nome, marca_id) VALUES (9, 'Mini 4 Pro', 1);
INSERT INTO modelo (id, nome, marca_id) VALUES (10, 'Air 3', 1);
INSERT INTO modelo (id, nome, marca_id) VALUES (11, 'EVO Lite+', 2);
INSERT INTO modelo (id, nome, marca_id) VALUES (12, 'Matrice 30', 1);
INSERT INTO modelo (id, nome, marca_id) VALUES (13, 'Tello', 4);
ALTER SEQUENCE modelo_id_seq RESTART WITH 14;

-- 9. Câmeras
INSERT INTO camera (id, modelo_id, marca_id, resolucao, zoom, estabilizacao, fps)
VALUES (1, 1, 1, '1080', 4, true, '60');

INSERT INTO camera (id, modelo_id, marca_id, resolucao, zoom, estabilizacao, fps)
VALUES (2, 2, 1, '1080', 9, true, '100');

INSERT INTO camera (id, modelo_id, marca_id, resolucao, zoom, estabilizacao, fps)
VALUES (3, 3, 2, '1080', 16, true, '30');

INSERT INTO camera (id, modelo_id, marca_id, resolucao, zoom, estabilizacao, fps)
VALUES (4, 4, 3, '1080', 28, true, '120');
ALTER SEQUENCE camera_id_seq RESTART WITH 5;

-- 10. Promoções
INSERT INTO promocao (id, nome, percentualdesconto, datainicio, datafim)
VALUES (1, 'Semana do Consumidor', 10.00, '2026-01-01 00:00:00', '2026-12-31 23:59:59');

INSERT INTO promocao (id, nome, percentualdesconto, datainicio, datafim)
VALUES (2, 'Queima de Estoque', 15.00, '2026-01-01 00:00:00', '2026-12-31 23:59:59');

INSERT INTO promocao (id, nome, percentualdesconto, datainicio, datafim)
VALUES (3, 'Operação Céu Aberto', 12.00, CURRENT_TIMESTAMP + INTERVAL '7 days', CURRENT_TIMESTAMP + INTERVAL '37 days');
ALTER SEQUENCE promocao_id_seq RESTART WITH 4;

-- 11. Drones (9 drones cadastrados)
-- Drone 1: DJI Mini 4 Pro
INSERT INTO drone (
    id, nome, marca_id, modelo_id, preco, quantidadedisponivel, ativa,
    tempovoopratico, pesodecolagem, altitudemaxima, velocidademaxima, alcancetransmissao,
    possuicamera, quantidademotores, comcontroleremoto, controladoporaplicativo,
    quantidadebaterias, duracaobateria, frequenciawifi, possuigps,
    fornecedor_id, camera_id, promocao_id
) VALUES (
    1, 'Drone DJI Mini 4 Pro', 1, 5, 6499.00, 15, true,
    34, 249.0, 4000, 58, 20000,
    true, 4, true, true,
    3, '34', '2.4', true,
    1, 1, 1
);

-- Drone 2: DJI Air 3
INSERT INTO drone (
    id, nome, marca_id, modelo_id, preco, quantidadedisponivel, ativa,
    tempovoopratico, pesodecolagem, altitudemaxima, velocidademaxima, alcancetransmissao,
    possuicamera, quantidademotores, comcontroleremoto, controladoporaplicativo,
    quantidadebaterias, duracaobateria, frequenciawifi, possuigps,
    fornecedor_id, camera_id, promocao_id
) VALUES (
    2, 'Drone DJI Air 3', 1, 6, 10899.00, 8, true,
    46, 720.0, 6000, 75, 20000,
    true, 4, true, true,
    3, '46', '2.4', true,
    1, 2, NULL
);

-- Drone 3: Autel EVO Lite+
INSERT INTO drone (
    id, nome, marca_id, modelo_id, preco, quantidadedisponivel, ativa,
    tempovoopratico, pesodecolagem, altitudemaxima, velocidademaxima, alcancetransmissao,
    possuicamera, quantidademotores, comcontroleremoto, controladoporaplicativo,
    quantidadebaterias, duracaobateria, frequenciawifi, possuigps,
    fornecedor_id, camera_id, promocao_id
) VALUES (
    3, 'Drone Autel EVO Lite+', 2, 7, 8499.00, 6, true,
    40, 835.0, 5000, 65, 12000,
    true, 4, true, true,
    2, '40', '2.4', true,
    2, 3, 2
);

-- Drone 4: DJI Mavic 3 Pro
INSERT INTO drone (
    id, nome, marca_id, modelo_id, preco, quantidadedisponivel, ativa,
    tempovoopratico, pesodecolagem, altitudemaxima, velocidademaxima, alcancetransmissao,
    possuicamera, quantidademotores, comcontroleremoto, controladoporaplicativo,
    quantidadebaterias, duracaobateria, frequenciawifi, possuigps,
    fornecedor_id, camera_id, promocao_id
) VALUES (
    4, 'Drone DJI Mavic 3 Pro', 1, 8, 18999.00, 4, true,
    43, 958.0, 6000, 76, 15000,
    true, 4, true, true,
    3, '43', '2.4', true,
    2, 4, NULL
);

INSERT INTO drone (
    id, nome, marca_id, modelo_id, preco, quantidadedisponivel, ativa,
    tempovoopratico, pesodecolagem, altitudemaxima, velocidademaxima, alcancetransmissao,
    possuicamera, quantidademotores, comcontroleremoto, controladoporaplicativo,
    quantidadebaterias, duracaobateria, frequenciawifi, possuigps,
    fornecedor_id, camera_id, promocao_id
) VALUES
(
    5, 'DJI Mini 4 Pro', 1, 9, 7499.00, 10, true,
    34, 249.0, 4000, 57, 20000,
    true, 4, true, true,
    2, '34', '2.4', true,
    2, 4, NULL
),
(
    6, 'DJI Air 3', 1, 10, 9999.00, 6, true,
    46, 720.0, 6000, 75, 20000,
    true, 4, true, true,
    3, '46', '2.4', true,
    2, 4, NULL
),
(
    7, 'Autel EVO Lite+', 2, 11, 8999.00, 5, true,
    40, 835.0, 4000, 67, 12000,
    true, 4, true, true,
    2, '40', '2.4', true,
    2, 4, NULL
),
(
    8, 'DJI Matrice 30', 1, 12, 32999.00, 3, true,
    41, 3770.0, 7000, 82, 15000,
    true, 4, true, true,
    2, '41', '2.4', true,
    2, 4, NULL
),
(
    9, 'Ryze Tello', 4, 13, 899.00, 15, true,
    13, 87.0, 3000, 28, 100,
    true, 4, true, true,
    1, '13', '2.4', true,
    2, 4, NULL
);

ALTER SEQUENCE drone_id_seq RESTART WITH 10;

-- 10. Avaliações
INSERT INTO avaliacao (id, nota, comentario, nomecliente, dataavaliacao, usuario_id, drone_id)
VALUES (1, 5, 'Drone excelente! Estabilidade impecável e qualidade de imagem profissional.', 'Lucas Silva', '2026-03-01 10:30:00', 2, 1);

INSERT INTO avaliacao (id, nota, comentario, nomecliente, dataavaliacao, usuario_id, drone_id)
VALUES (2, 5, 'A teleobjetiva do Air 3 traz um diferencial absurdo para filmagens cinematográficas.', 'Lucas Silva', '2026-03-05 14:15:00', 2, 2);
ALTER SEQUENCE avaliacao_id_seq RESTART WITH 3;

-- 11. Favoritos
INSERT INTO favoritos (id, usuario_id, drone_id) VALUES (1, 2, 1);
INSERT INTO favoritos (id, usuario_id, drone_id) VALUES (2, 2, 4);
ALTER SEQUENCE favoritos_id_seq RESTART WITH 3;

-- 12. Pedidos, Itens e Pagamentos
-- Pedido 1 (Pago via PIX)
INSERT INTO pedido (id, datapedido, valortotal, statuspedido, usuario_id, ruaentrega, bairroentrega, cidadeentrega, estadoentrega, cepentrega)
VALUES (1, '2026-03-10 15:20:00', 6499.00, 'PAGO', 2, 'Quadra 104 Sul, Rua SE 5, Lote 25', 'Plano Diretor Sul', 'Palmas', 'TO', '77020-018');

INSERT INTO itempedido (id, quantidade, precounitario, drone_id, pedido_id)
VALUES (1, 1, 6499.00, 1, 1);

INSERT INTO pagamento (id, valor, statuspagamento, pedido_id)
VALUES (1, 6499.00, 'APROVADO', 1);

INSERT INTO pagamentopix (id, chavepix)
VALUES (1, 'cliente@example.com');

-- Pedido 2 (Pago via Cartão de Crédito)
INSERT INTO pedido (id, datapedido, valortotal, statuspedido, usuario_id, ruaentrega, bairroentrega, cidadeentrega, estadoentrega, cepentrega)
VALUES (2, '2026-03-12 11:00:00', 10899.00, 'PAGO', 2, 'Quadra 104 Sul, Rua SE 5, Lote 25', 'Plano Diretor Sul', 'Palmas', 'TO', '77020-018');

INSERT INTO itempedido (id, quantidade, precounitario, drone_id, pedido_id)
VALUES (2, 1, 10899.00, 2, 2);

INSERT INTO pagamento (id, valor, statuspagamento, pedido_id)
VALUES (2, 10899.00, 'APROVADO', 2);

INSERT INTO pagamentocartao (id)
VALUES (2);

-- Pedidos adicionais (IDs >= 3) em datas relativas para demonstração do Dashboard Admin
-- Pedido 3 (ENTREGUE, SP, últimos 30 dias — DJI Matrice 30)
INSERT INTO pedido (id, datapedido, valortotal, statuspedido, usuario_id, ruaentrega, bairroentrega, cidadeentrega, estadoentrega, cepentrega, codigorastreio, enviadoem, entregueem)
VALUES (3, CURRENT_TIMESTAMP - INTERVAL '4 days', 32999.00, 'ENTREGUE', 2, 'Av. Paulista, 1200', 'Bela Vista', 'São Paulo', 'SP', '01310-100', 'BR300100200SP', CURRENT_TIMESTAMP - INTERVAL '3 days', CURRENT_TIMESTAMP - INTERVAL '1 day');

INSERT INTO itempedido (id, quantidade, precounitario, drone_id, pedido_id)
VALUES (3, 1, 32999.00, 8, 3);

INSERT INTO pagamento (id, valor, statuspagamento, pedido_id, pagoem)
VALUES (3, 32999.00, 'APROVADO', 3, CURRENT_TIMESTAMP - INTERVAL '4 days');

INSERT INTO pagamentopix (id, chavepix)
VALUES (3, 'cliente@example.com');

-- Pedido 4 (ENVIADO, RJ, últimos 30 dias — 2x Drone DJI Mini 4 Pro)
INSERT INTO pedido (id, datapedido, valortotal, statuspedido, usuario_id, ruaentrega, bairroentrega, cidadeentrega, estadoentrega, cepentrega, codigorastreio, enviadoem)
VALUES (4, CURRENT_TIMESTAMP - INTERVAL '7 days', 11698.20, 'ENVIADO', 2, 'Av. Atlântica, 450', 'Copacabana', 'Rio de Janeiro', 'RJ', '22021-001', 'BR400100200RJ', CURRENT_TIMESTAMP - INTERVAL '5 days');

INSERT INTO itempedido (id, quantidade, precounitario, drone_id, pedido_id)
VALUES (4, 2, 5849.10, 1, 4);

INSERT INTO pagamento (id, valor, statuspagamento, pedido_id, pagoem)
VALUES (4, 11698.20, 'APROVADO', 4, CURRENT_TIMESTAMP - INTERVAL '7 days');

INSERT INTO pagamentocartao (id)
VALUES (4);

-- Pedido 5 (EM_SEPARACAO, MG, últimos 30 dias — Drone Autel EVO Lite+ + Ryze Tello)
INSERT INTO pedido (id, datapedido, valortotal, statuspedido, usuario_id, ruaentrega, bairroentrega, cidadeentrega, estadoentrega, cepentrega)
VALUES (5, CURRENT_TIMESTAMP - INTERVAL '2 days', 9022.15, 'EM_SEPARACAO', 2, 'Av. Afonso Pena, 900', 'Centro', 'Belo Horizonte', 'MG', '30130-003');

INSERT INTO itempedido (id, quantidade, precounitario, drone_id, pedido_id)
VALUES (5, 1, 7224.15, 3, 5);

INSERT INTO itempedido (id, quantidade, precounitario, drone_id, pedido_id)
VALUES (6, 2, 899.00, 9, 5);

INSERT INTO pagamento (id, valor, statuspagamento, pedido_id, pagoem)
VALUES (5, 9022.15, 'APROVADO', 5, CURRENT_TIMESTAMP - INTERVAL '2 days');

INSERT INTO pagamentopix (id, chavepix)
VALUES (5, 'cliente@example.com');

-- Pedido 6 (PAGO aguardando separação, PR, últimos 30 dias — DJI Mavic 3 Pro)
INSERT INTO pedido (id, datapedido, valortotal, statuspedido, usuario_id, ruaentrega, bairroentrega, cidadeentrega, estadoentrega, cepentrega)
VALUES (6, CURRENT_TIMESTAMP - INTERVAL '1 day', 18999.00, 'PAGO', 2, 'Rua XV de Novembro, 320', 'Centro', 'Curitiba', 'PR', '80020-310');

INSERT INTO itempedido (id, quantidade, precounitario, drone_id, pedido_id)
VALUES (7, 1, 18999.00, 4, 6);

INSERT INTO pagamento (id, valor, statuspagamento, pedido_id, pagoem)
VALUES (6, 18999.00, 'APROVADO', 6, CURRENT_TIMESTAMP - INTERVAL '1 day');

INSERT INTO pagamentocartao (id)
VALUES (6);

-- Pedido 7 (ENTREGUE, TO, últimos 30 dias — DJI Air 3)
INSERT INTO pedido (id, datapedido, valortotal, statuspedido, usuario_id, ruaentrega, bairroentrega, cidadeentrega, estadoentrega, cepentrega, codigorastreio, enviadoem, entregueem)
VALUES (7, CURRENT_TIMESTAMP - INTERVAL '12 days', 10899.00, 'ENTREGUE', 2, 'Quadra 104 Sul, Rua SE 5, Lote 25', 'Plano Diretor Sul', 'Palmas', 'TO', '77020-018', 'BR700100200TO', CURRENT_TIMESTAMP - INTERVAL '10 days', CURRENT_TIMESTAMP - INTERVAL '8 days');

INSERT INTO itempedido (id, quantidade, precounitario, drone_id, pedido_id)
VALUES (8, 1, 10899.00, 2, 7);

INSERT INTO pagamento (id, valor, statuspagamento, pedido_id, pagoem)
VALUES (7, 10899.00, 'APROVADO', 7, CURRENT_TIMESTAMP - INTERVAL '12 days');

INSERT INTO pagamentopix (id, chavepix)
VALUES (7, 'cliente@example.com');

-- Pedido 8 (CANCELADO, SP, últimos 30 dias — não soma receita, entra na taxa de cancelamento)
INSERT INTO pedido (id, datapedido, valortotal, statuspedido, usuario_id, ruaentrega, bairroentrega, cidadeentrega, estadoentrega, cepentrega, estoqueestornado)
VALUES (8, CURRENT_TIMESTAMP - INTERVAL '9 days', 8999.00, 'CANCELADO', 2, 'Av. Faria Lima, 2100', 'Itaim Bibi', 'São Paulo', 'SP', '01452-000', true);

INSERT INTO itempedido (id, quantidade, precounitario, drone_id, pedido_id)
VALUES (9, 1, 8999.00, 7, 8);

INSERT INTO pagamento (id, valor, statuspagamento, pedido_id)
VALUES (8, 8999.00, 'CANCELADO', 8);

INSERT INTO pagamentopix (id, chavepix)
VALUES (8, 'cliente@example.com');

-- Pedido 9 (ENTREGUE, SP, período anterior 31-60 dias — alimenta comparativo dos KPIs)
INSERT INTO pedido (id, datapedido, valortotal, statuspedido, usuario_id, ruaentrega, bairroentrega, cidadeentrega, estadoentrega, cepentrega, codigorastreio, enviadoem, entregueem)
VALUES (9, CURRENT_TIMESTAMP - INTERVAL '38 days', 18999.00, 'ENTREGUE', 2, 'Rua Augusta, 500', 'Consolação', 'São Paulo', 'SP', '01304-000', 'BR900100200SP', CURRENT_TIMESTAMP - INTERVAL '36 days', CURRENT_TIMESTAMP - INTERVAL '33 days');

INSERT INTO itempedido (id, quantidade, precounitario, drone_id, pedido_id)
VALUES (10, 1, 18999.00, 4, 9);

INSERT INTO pagamento (id, valor, statuspagamento, pedido_id, pagoem)
VALUES (9, 18999.00, 'APROVADO', 9, CURRENT_TIMESTAMP - INTERVAL '38 days');

INSERT INTO pagamentocartao (id)
VALUES (9);

-- Pedido 10 (ENTREGUE, RJ, período anterior 31-60 dias)
INSERT INTO pedido (id, datapedido, valortotal, statuspedido, usuario_id, ruaentrega, bairroentrega, cidadeentrega, estadoentrega, cepentrega, codigorastreio, enviadoem, entregueem)
VALUES (10, CURRENT_TIMESTAMP - INTERVAL '45 days', 14448.30, 'ENTREGUE', 2, 'Rua Visconde de Pirajá, 200', 'Ipanema', 'Rio de Janeiro', 'RJ', '22410-000', 'BR100100200RJ', CURRENT_TIMESTAMP - INTERVAL '43 days', CURRENT_TIMESTAMP - INTERVAL '40 days');

INSERT INTO itempedido (id, quantidade, precounitario, drone_id, pedido_id)
VALUES (11, 2, 7224.15, 3, 10);

INSERT INTO pagamento (id, valor, statuspagamento, pedido_id, pagoem)
VALUES (10, 14448.30, 'APROVADO', 10, CURRENT_TIMESTAMP - INTERVAL '45 days');

INSERT INTO pagamentopix (id, chavepix)
VALUES (10, 'cliente@example.com');

-- Pedido 11 (CANCELADO, MG, período anterior 31-60 dias)
INSERT INTO pedido (id, datapedido, valortotal, statuspedido, usuario_id, ruaentrega, bairroentrega, cidadeentrega, estadoentrega, cepentrega, estoqueestornado)
VALUES (11, CURRENT_TIMESTAMP - INTERVAL '42 days', 6499.00, 'CANCELADO', 2, 'Av. Contorno, 1500', 'Funcionários', 'Belo Horizonte', 'MG', '30110-008', true);

INSERT INTO itempedido (id, quantidade, precounitario, drone_id, pedido_id)
VALUES (12, 1, 6499.00, 1, 11);

INSERT INTO pagamento (id, valor, statuspagamento, pedido_id)
VALUES (11, 6499.00, 'CANCELADO', 11);

INSERT INTO pagamentocartao (id)
VALUES (11);

ALTER SEQUENCE pedido_id_seq RESTART WITH 12;
ALTER SEQUENCE itempedido_id_seq RESTART WITH 13;
ALTER SEQUENCE pagamento_id_seq RESTART WITH 12;

-- ==============================================================================
-- 10. Cupons de Desconto de Exemplo
-- ==============================================================================
INSERT INTO cupom (id, codigo, descricao, tipo_desconto, valor_desconto, valor_minimo_pedido, desconto_maximo, data_inicio, data_fim, limite_usos_total, usos_atuais, limite_usos_por_cliente, ativo, versao)
VALUES
    (1, 'BEMVINDO10', '10% de desconto na primeira missão (teto de R$ 500)', 'PERCENTUAL', 10.00, 500.00, 500.00, CURRENT_TIMESTAMP - INTERVAL '30 days', CURRENT_TIMESTAMP + INTERVAL '365 days', 500, 0, 1, true, 0),
    (2, 'DRONE250', 'R$ 250,00 de desconto em pedidos acima de R$ 1.500', 'VALOR_FIXO', 250.00, 1500.00, NULL, CURRENT_TIMESTAMP - INTERVAL '30 days', CURRENT_TIMESTAMP + INTERVAL '365 days', 200, 0, 2, true, 0),
    (3, 'FRETEZERO', 'Frete econômico grátis em pedidos a partir de R$ 300', 'FRETE_GRATIS', 0.00, 300.00, NULL, CURRENT_TIMESTAMP - INTERVAL '30 days', CURRENT_TIMESTAMP + INTERVAL '365 days', NULL, 0, 3, true, 0);

ALTER SEQUENCE cupom_id_seq RESTART WITH 4;
