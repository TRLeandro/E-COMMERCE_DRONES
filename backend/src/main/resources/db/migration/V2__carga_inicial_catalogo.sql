-- ==============================================================================
-- V2__carga_inicial_catalogo.sql
-- Carga inicial do catálogo de produção (localidades, fornecedores, marcas,
-- modelos, câmeras, promoções, drones e drone de teste R$ 5,00 para Asaas).
-- Não insere usuários ou pedidos fictícios (usuários são geridos via Keycloak).
-- ==============================================================================

-- 1. Estados
INSERT INTO estado (id, nome) VALUES
    (1, 'Tocantins'),
    (2, 'São Paulo'),
    (3, 'Rio de Janeiro')
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('estado', 'id'), COALESCE((SELECT MAX(id) FROM estado), 1));

-- 2. Cidades
INSERT INTO cidade (id, nome, estado_id) VALUES
    (1, 'Palmas', 1),
    (2, 'São Paulo', 2),
    (3, 'Campinas', 2),
    (4, 'Rio de Janeiro', 3)
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('cidade', 'id'), COALESCE((SELECT MAX(id) FROM cidade), 1));

-- 3. Endereços dos Fornecedores (sem vínculo de usuário)
INSERT INTO endereco (id, rua, bairro, cep, isprincipal, cidade_id, usuario_id) VALUES
    (1, 'Avenida JK, 150', 'Plano Diretor Sul', '77001-000', TRUE, 1, NULL),
    (2, 'Avenida Paulista, 1000', 'Bela Vista', '01310-100', TRUE, 2, NULL)
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('endereco', 'id'), COALESCE((SELECT MAX(id) FROM endereco), 1));

-- 4. Fornecedores
INSERT INTO fornecedor (id, nome, cnpj, email, telefone, ativo, endereco_id) VALUES
    (1, 'FlyTech Distribuidora de Drones', '11.222.333/0001-81', 'contato@flytech.com.br', '(63) 3215-1000', TRUE, 1),
    (2, 'AeroBrasil Tecnologia', '22.333.444/0001-81', 'contato@aerobrasil.com.br', '(11) 3456-7890', TRUE, 2)
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('fornecedor', 'id'), COALESCE((SELECT MAX(id) FROM fornecedor), 1));

-- 5. Marcas
INSERT INTO marca (id, nome) VALUES
    (1, 'DJI'),
    (2, 'Autel Robotics'),
    (3, 'Hasselblad'),
    (4, 'Ryze')
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('marca', 'id'), COALESCE((SELECT MAX(id) FROM marca), 1));

-- 6. Modelos
INSERT INTO modelo (id, nome, marca_id) VALUES
    (1, 'DJI 4K HDR Mini', 1),
    (2, 'Dual Camera 4K Wide + Tele', 1),
    (3, 'Autel 6K Super-Resolution', 2),
    (4, 'Hasselblad 4/3 CMOS Tri-Camera', 3),
    (5, 'Mini 4 Pro Fly More', 1),
    (6, 'Air 3 Fly More Combo', 1),
    (7, 'EVO Lite+ Premium', 2),
    (8, 'Mavic 3 Pro Cine', 1),
    (9, 'Matrice 30', 1),
    (10, 'Tello', 4)
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('modelo', 'id'), COALESCE((SELECT MAX(id) FROM modelo), 1));

-- 7. Câmeras
INSERT INTO camera (id, modelo_id, marca_id, resolucao, zoom, estabilizacao, fps) VALUES
    (1, 1, 1, '1080', 4, TRUE, '60'),
    (2, 2, 1, '1080', 9, TRUE, '100'),
    (3, 3, 2, '1080', 16, TRUE, '30'),
    (4, 4, 3, '1080', 28, TRUE, '120')
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('camera', 'id'), COALESCE((SELECT MAX(id) FROM camera), 1));

-- 8. Promoções
INSERT INTO promocao (id, nome, percentualdesconto, datainicio, datafim) VALUES
    (1, 'Semana do Consumidor', 10.00, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '180 days'),
    (2, 'Queima de Estoque', 15.00, CURRENT_TIMESTAMP - INTERVAL '1 day', CURRENT_TIMESTAMP + INTERVAL '180 days')
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('promocao', 'id'), COALESCE((SELECT MAX(id) FROM promocao), 1));

-- 9. Drones do Catálogo + Drone Teste R$ 5,00 (valor mínimo Asaas Produção, sem promoção)
INSERT INTO drone (
    id, nome, marca_id, modelo_id, preco, quantidadedisponivel, ativa,
    tempovoopratico, pesodecolagem, altitudemaxima, velocidademaxima, alcancetransmissao,
    possuicamera, quantidademotores, comcontroleremoto, controladoporaplicativo,
    quantidadebaterias, duracaobateria, frequenciawifi, possuigps,
    fornecedor_id, camera_id, promocao_id
) VALUES
(
    1, 'Drone DJI Mini 4 Pro', 1, 5, 6499.00, 15, TRUE,
    34, 249.0, 4000, 58, 20000,
    TRUE, 4, TRUE, TRUE,
    3, '34', '2.4', TRUE,
    1, 1, 1
),
(
    2, 'Drone DJI Air 3', 1, 6, 10899.00, 8, TRUE,
    46, 720.0, 6000, 75, 20000,
    TRUE, 4, TRUE, TRUE,
    3, '46', '2.4', TRUE,
    1, 2, NULL
),
(
    3, 'Drone Autel EVO Lite+', 2, 7, 8499.00, 6, TRUE,
    40, 835.0, 5000, 65, 12000,
    TRUE, 4, TRUE, TRUE,
    2, '40', '2.4', TRUE,
    2, 3, 2
),
(
    4, 'Drone DJI Mavic 3 Pro', 1, 8, 18999.00, 4, TRUE,
    43, 958.0, 6000, 76, 15000,
    TRUE, 4, TRUE, TRUE,
    3, '43', '2.4', TRUE,
    2, 4, NULL
),
(
    5, 'Drone DJI Matrice 30', 1, 9, 32999.00, 3, TRUE,
    41, 3770.0, 7000, 82, 15000,
    TRUE, 4, TRUE, TRUE,
    2, '41', '2.4', TRUE,
    2, 4, NULL
),
(
    6, 'Drone Ryze Tello', 4, 10, 899.00, 15, TRUE,
    13, 87.0, 3000, 28, 100,
    TRUE, 4, TRUE, TRUE,
    1, '13', '2.4', TRUE,
    2, 4, NULL
),
(
    7, 'Drone Teste Asaas PIX', 4, 10, 5.00, 10, TRUE,
    10, 80.0, 100, 20, 100,
    FALSE, 4, FALSE, TRUE,
    1, '10', '2.4', FALSE,
    1, NULL, NULL
)
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('drone', 'id'), COALESCE((SELECT MAX(id) FROM drone), 1));
