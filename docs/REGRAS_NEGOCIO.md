# Regras de Negócio - E-Commerce de Drones

Este documento detalha o comportamento esperado do sistema **E-Commerce de Drones**, descrevendo suas entidades de domínio, fluxos operacionais, validações de integridade e regras de negócio aplicadas no backend e frontend.

---

## 1. Visão Geral das Entidades de Domínio

O domínio do sistema é particionado nos seguintes pacotes e entidades:

### 1.1 Usuários e Segurança (`drones.model.usuario`)
- **`Usuario`**:
  - Representa os atores do sistema, tanto administradores (`ADMIN`) quanto clientes compradores (`CLIENTE`).
  - Atributos principais: `id`, `keycloakId` (identificador único `sub` do usuário no Keycloak), `login` (único, obrigatório), `perfil` (`ADMIN` ou `CLIENTE`), `email` (único, formato de email válido), `nomeCompleto`, `cpf` (único, formato com máscara ou 11 dígitos), `telefone`, `ativo` (flag booleano), `asaasCustomerId` (identificador do cliente no Asaas), `enderecos` (lista 1:N) e `enderecoPrincipalId` (identificador do endereço padrão). **Nenhuma senha é armazenada no banco de dados do e-commerce**; credenciais e tokens são gerenciados exclusivamente pelo Keycloak.
- **`Perfil` (Enum)**:
  - `ADMIN`: Acesso irrestrito a funcionalidades de gestão de catálogo, fornecedores, promoções, análise de pedidos e criação de outros administradores.
  - `CLIENTE`: Acesso a compras, vitrine, favoritos, avaliações, gestão do próprio perfil e pedidos próprios.
- **`TokenResetarSenha`**:
  - Registra solicitações de recuperação de senha.
  - Atributos: `id`, `token` (código numérico aleatório de 6 dígitos gerado com `SecureRandom`), `expiracao` (data/hora limite de validade — 5 minutos após a emissão), `usado` (indica se já foi consumido ou invalidado), `tentativas` (contador de tentativas incorretas de validação, bloqueando o código ao atingir 5), `criadoEm` (data/hora de emissão) e `usuario` (relação ManyToOne).

### 1.2 Localidades e Fornecedores (`drones.model.fornecedor`)
- **`Estado`**:
  - Unidade federativa (`id`, `nome`). Relaciona-se com `Cidade` (1:N).
- **`Cidade`**:
  - Município (`id`, `nome`, `estado`). Relaciona-se com `Endereco` (1:N).
- **`Endereco`**:
  - Endereço físico completo (`id`, `rua`, `bairro`, `cep`, `cidade`, `isPrincipal`).
  - Pode pertencer a um `Usuario` (OneToMany) ou a um `Fornecedor` (OneToOne).
- **`Fornecedor`**:
  - Empresa parceira/distribuidora que fornece os drones.
  - Atributos: `id`, `nome` (razão social/nome fantasia), `cnpj` (único, validado pelo algoritmo oficial brasileiro), `email` (único), `telefone`, `ativo` (status operacional), `endereco` (relação OneToOne em cascata) e `drones` (lista de produtos fornecidos).

### 1.3 Catálogo de Drones (`drones.model.drones`)
- **`Marca`**:
  - Fabricante de drones ou câmeras (ex: DJI, Autel Robotics). Possui `id`, `nome` e lista de `modelos` (1:N).
- **`Modelo`**:
  - Modelo específico vinculado obrigatoriamente a uma `Marca` (`id`, `nome`, `marca`).
- **`Camera`**:
  - Equipamento óptico integrado ou acoplável ao drone.
  - Atributos: `id`, `marca` (ManyToOne), `modelo` (ManyToOne), `resolucao` (ex: "4K", "1080p"), `zoom` (multiplicador inteiro), `estabilizacao` (booleano) e `fps` (taxa de quadros por segundo).
- **`Drone`**:
  - Produto central do e-commerce.
  - Atributos comerciais: `id`, `nome`, `marca` (ManyToOne), `modelo` (ManyToOne), `fornecedor` (ManyToOne), `preco` (double), `quantidadeDisponivel` (inteiro, controle de estoque), `ativa` (visibilidade na loja), `promocao` (ManyToOne opcional).
  - Especificações técnicas: `tempoVooPratico` (minutos), `pesoDecolagem` (gramas), `altitudeMaxima` (metros), `velocidadeMaxima` (km/h), `alcanceTransmissao` (metros), `possuiCamera` (booleano), `camera` (ManyToOne opcional), `quantidadeMotores` (inteiro), `comControleRemoto` (booleano), `controladoPorAplicativo` (booleano), `quantidadeBaterias` (inteiro), `duracaoBateria` (minutos/descrição), `frequenciaWifi` (GHz) e `possuiGPS` (booleano).
  - Mídias: `imagens` (lista de `DroneImage`, OneToMany cascade).
- **`DroneImage`**:
  - Imagem do produto armazenada em Object Storage S3 e entregue via streaming pelo backend (`GET /drones/imagens/{id}/arquivo`).
  - Atributos: `id`, `caminho` (chave do objeto no bucket S3 no formato `drones/{droneId}/{uuid}.{ext}`), `principal` (booleano indicando foto de capa), `ordem` (posição de ordenação) e `drone` (ManyToOne).
- **`Avaliacao`**:
  - Feedback de compradores sobre o produto.
  - Atributos: `id`, `nota` (inteiro de 1 a 5), `comentario` (texto de até 1000 caracteres), `nomeCliente` (snapshot do nome completo cadastrado no perfil, ou `<desconhecido>` se vazio/ausente), `dataAvaliacao` (timestamp), `usuario` (ManyToOne) e `drone` (ManyToOne).
  - Cada avaliação pertence diretamente a um drone e a um usuário autenticado; avaliações não respondem nem se associam a outras avaliações. Um usuário pode registrar no máximo uma avaliação por drone. A consulta pública exibe primeiro as mais recentes, em páginas de até 5 avaliações.
- **`Favorito`**:
  - Marcador de item preferido pelo usuário (`id`, `usuario`, `drone`).

### 1.4 Campanhas e Promoções (`drones.model.promocao`)
- **`Promocao`**:
  - Campanha de desconto aplicável a produtos.
  - Atributos: `id`, `nome`, `percentualDesconto` (BigDecimal de desconto, ex: 10.00 para 10%), `dataInicio` (timestamp), `dataFim` (timestamp) e `drones` (lista de produtos vinculados).

### 1.4.1 Cupons de Desconto (`drones.model.cupom`)
- **`Cupom`**:
  - Código promocional aplicável no checkout por clientes autenticados.
  - Atributos: `id`, `codigo` (único, normalizado em maiúsculas), `descricao`, `tipoDesconto` (`PERCENTUAL`, `VALOR_FIXO`, `FRETE_GRATIS`), `valorDesconto`, `valorMinimoPedido` (opcional), `descontoMaximo` (teto em R$ opcional para `PERCENTUAL`), `dataInicio`, `dataFim`, `limiteUsosTotal`, `usosAtuais`, `limiteUsosPorCliente`, `ativo` e `versao` (`@Version`).
- **`TipoDescontoCupom` (Enum)**:
  - `PERCENTUAL`: desconto percentual sobre o subtotal dos itens (limitado por `descontoMaximo`, se configurado).
  - `VALOR_FIXO`: desconto nominal em reais sobre o subtotal dos itens.
  - `FRETE_GRATIS`: zera o frete `ECONOMICO` (ou concede desconto equivalente ao valor do `ECONOMICO` quando o cliente opta por `EXPRESSO`).
- **`CupomUso`**:
  - Rastreia cada aplicação de cupom por `cupom`, `usuario` e `pedido` (`valorDescontoAplicado`, `usadoEm`, `estornado`, `estornadoEm`) para controle de cota por cliente e estorno idempotente.

### 1.5 Pedidos e Checkout (`drones.model.pedido`)
- **`ModalidadeFrete` (Enum)**:
  - `ECONOMICO` (PAC) e `EXPRESSO` (SEDEX).
- **`Pedido`**:
  - Transação de compra de um cliente.
  - Atributos: `id`, `usuario` (ManyToOne), `dataPedido` (timestamp), `subtotalItens`, `valorDesconto`, `cupomCodigo`, `cupom` (ManyToOne opcional), `modalidadeFrete`, `valorFrete`, `prazoEntregaDias`, `valorTotal` ($\max(0, \text{subtotalItens} - \text{valorDesconto} + \text{valorFrete})$), `statusPedido` (Enum `StatusPedido`), `itens` (lista de `ItemPedido`, OneToMany), `pagamentos` (lista `1:N` de `Pagamento` ordenada da mais recente para a mais antiga), `estoqueEstornado` (boolean, controle de idempotência do estorno assíncrono), `expiraEm` (prazo de 24h para pagamento), `codigoRastreio`, `enviadoEm` e `entregueEm`.
  - Snapshot de entrega: `ruaEntrega`, `bairroEntrega`, `cidadeEntrega`, `estadoEntrega`, `cepEntrega`.
- **`ItemPedido`**:
  - Item unitário da compra: `id`, `drone` (ManyToOne), `quantidade` (inteiro positivo), `precoUnitario` (preço unitário efetivamente cobrado na data do pedido) e método derivado `getSubtotal()`.
- **`StatusPedido` (Enum)**:
  - `PENDENTE`: Pedido criado no sistema aguardando liquidação do pagamento dentro da janela de 24h.
  - `PAGO`: Pagamento validado e aprovado com sucesso; pedido pronto para separação/expedição.
  - `EM_SEPARACAO`: Pedido em preparação logística pela administração.
  - `ENVIADO`: Pedido despachado para entrega (com `codigoRastreio` opcional).
  - `ENTREGUE`: Pedido entregue ao cliente.
  - `CANCELADO`: Pedido cancelado (por ação do usuário, estorno do gateway ou expiração de 24h), com estoque estornado.
- **`Pagamento` (Classe Abstrata JPA Joined)**:
  - `id`, `valor` (Double, estritamente igual ao valor total do pedido), `statusPagamento` (Enum `StatusPagamento`), `pedido` (ManyToOne), `asaasPaymentId`, `invoiceUrl`, `motivoRecusa`, `criadoEm`, `atualizadoEm` e `pagoEm`.
- **`PagamentoPix`**:
  - Especialização de `Pagamento` para transações instantâneas via Asaas. Atributos adicionais: `chavePix`, `pixQrCodeBase64`, `pixCopiaECola` e `pixExpiracao`.
- **`PagamentoCartao`**:
  - Especialização de `Pagamento` para cobrança por cartão via página segura hospedada no Asaas (`invoiceUrl`); não coleta nem persiste dados sensíveis de cartão no e-commerce.
- **`StatusPagamento` (Enum)**:
  - `PROCESSANDO`: Tentativa registrada aguardando criação da cobrança no Asaas pela fila `pagamentos.processamento`.
  - `PENDENTE`: Cobrança criada no Asaas aguardando pagamento do cliente (QR Code PIX ou link `invoiceUrl`).
  - `APROVADO`: Transação autorizada/confirmada pelo gateway.
  - `RECUSADO`: Tentativa recusada ou vencida no gateway (pedido permanece `PENDENTE` na janela de 24h para nova tentativa).
  - `EXPIRADO`: Cobrança encerrada após expiração do prazo de 24h sem liquidação.
  - `CANCELADO`: Cobrança cancelada antes da confirmação.
  - `ESTORNADO`: Cobrança paga e devolvida financeiramente (`refund`) no gateway.

### 1.6 Mensageria e Idempotência (`drones.model.messaging`)
- **`EventoProcessado`**:
  - Registra identificadores (`eventoId`, `fila`, `processadoEm`) das mensagens consumidas do RabbitMQ para impedir processamento duplicado em entregas *at-least-once*.

---

## 2. Fluxos e Regras Operacionais

### 2.1 Fluxo de Autenticação e Gestão de Usuários (Keycloak OAuth 2.0 / OIDC)
1. **Cadastro de Clientes (`POST /clientes`)**:
   - Qualquer visitante pode se cadastrar como cliente informando `login`, `senha` e `email`. O `login` deve conter apenas letras Unicode, entre 3 e 50 caracteres.
   - O backend valida a unicidade do `login` e `email`, cria o usuário no Realm `drones` do Keycloak (atribuindo a role `CLIENTE`) via Keycloak Admin REST API e persiste o `Usuario` local com `keycloakId` e `Perfil.CLIENTE` (sem armazenar senha no PostgreSQL). Em falha na persistência local, o usuário criado no Keycloak é removido por compensação.
2. **Cadastro e Desativação de Administradores (`POST /usuarios/admin`, `DELETE /usuarios/admin/{id}`)**:
   - Somente usuários autenticados com a Role `ADMIN` podem registrar novos administradores ou desativá-los.
   - A criação registra o usuário no Keycloak com a role `ADMIN` e o perfil local `Perfil.ADMIN`. A desativação marca `ativo = false` localmente, desabilita a conta no Keycloak e encerra suas sessões ativas.
3. **Autenticação (`POST /auth/login`)**:
   - O frontend Angular envia `login` e `senha` exclusivamente ao backend Quarkus, que intermedia o fluxo OAuth 2.0 / OIDC contra o Keycloak.
   - Estando ativo (`ativo = true`), o backend sincroniza o vínculo local (ou provisiona o usuário JIT caso exista apenas no Keycloak) e devolve `accessToken`, `refreshToken`, `expiresIn` e os dados do usuário autenticado (`AuthUserResponseDTO`).
4. **Identificação e Renovação de Sessão (`GET /auth/me` e `POST /auth/refresh`)**:
   - `GET /auth/me` valida o token OIDC no backend (`quarkus-oidc`) e retorna os dados e papéis (`ADMIN`/`CLIENTE`) do usuário autenticado.
   - `POST /auth/refresh` renova os tokens junto ao Keycloak sem expor segredos de cliente no frontend.
5. **Logout (`POST /auth/logout`)**:
   - O frontend limpa os tokens armazenados localmente e aciona o backend (`POST /auth/logout`), que invalida o `refreshToken` ou as sessões do usuário diretamente no endpoint OIDC de logout/admin do Keycloak.
6. **Recuperação de Senha ("Esqueci minha senha")**:
   - O cliente solicita recuperação informando seu e-mail cadastrado (`POST /clientes/esqueci-senha`, endpoint público `@PermitAll`). O e-mail deve pertencer obrigatoriamente a um usuário cadastrado e ativo; caso contrário, retorna erro de validação HTTP 422 (`Email não encontrado`).
   - Ao emitir um novo código, quaisquer códigos anteriores não usados do mesmo usuário são invalidados (`usado = true`).
   - O sistema gera um código numérico aleatório de 6 dígitos (`SecureRandom`), persiste `TokenResetarSenha` com validade estrita de **5 minutos** (`expiracao = criadoEm + 5 min`) e publica o evento pós-commit na fila `notificacoes.email` para envio do template HTML via Quarkus Mailer + Qute contendo o código e o link para `/resetar-senha?email=...`.
   - Na redefinição (`POST /clientes/resetar-senha`, endpoint público `@PermitAll`), o cliente informa `email`, `token` (6 dígitos) e `novaSenha` (mínimo 6 caracteres). O backend valida o e-mail, verifica validade/expiração do código ativo mais recente do usuário e compara o código em tempo constante.
   - Em caso de código incorreto, o contador `tentativas` é incrementado em transação independente (`REQUIRES_NEW`) para evitar rollback; ao atingir **5 tentativas incorretas** (ou após expiração de 5 minutos), o código é invalidado (`usado = true`) e o usuário deve solicitar um novo código.
   - Com código válido, a senha do usuário é atualizada diretamente no Keycloak e o registro é marcado como `usado = true` (uso único).
7. **Alteração de Senha**:
   - O usuário autenticado pode alterar sua própria senha fornecendo a senha atual e a nova senha. O backend valida a senha atual contra o Keycloak e atualiza a nova senha via Keycloak Admin REST API.

### 2.2 Fluxo de Endereços do Cliente
1. Um cliente pode cadastrar múltiplos endereços residenciais ou de entrega.
2. Cada endereço é composto por `rua`, `bairro`, `cep` e relacionamento obrigatório com `Cidade` (que referencia `Estado`).
3. O cliente possui um `enderecoPrincipalId`.
4. Ao adicionar ou editar um endereço com a flag `isPrincipal = true`:
   - Todos os outros endereços do usuário têm `isPrincipal` ajustado para `false`.
   - O campo `enderecoPrincipalId` do usuário é atualizado com o ID deste endereço.
5. Um cliente não pode remover um endereço caso ele seja o único registrado em sua conta.

### 2.3 Fluxo de Catálogo, Marcas e Modelos
1. **Consistência de Marca e Modelo**:
   - Um `Modelo` obrigatoriamente pertence a uma `Marca` (`modelo.marca != null`).
   - Ao cadastrar ou atualizar um `Drone` ou uma `Camera`, o sistema valida se a `Marca` informada é exatamente a dona do `Modelo` selecionado:
     $$\text{modelo.getMarca().getId()} == \text{marca.getId()}$$
   - Caso contrário, uma `ValidationException` com a mensagem `"O modelo selecionado não pertence à marca escolhida"` é disparada.
2. **Fornecedor Obrigatório**:
   - Todo drone cadastrado deve estar associado a um `Fornecedor` ativo no sistema.
3. **Gerenciamento de Imagens do Drone**:
   - Cada drone pode possuir no máximo 5 imagens vinculadas. Tentativas de adicionar mais de 5 geram erro de validação.
   - Uma imagem pode ser definida como principal (`principal = true`).
   - Ao marcar uma imagem como principal, todas as outras imagens do drone são definidas como `principal = false`.
   - Ao remover uma imagem do banco de dados (ou excluir o drone), o objeto correspondente no bucket S3 é removido de forma idempotente. Se o objeto estiver ausente no storage (por exemplo, após reinício do AWS Emulator em memória), a remoção no banco segue normalmente e a leitura via endpoint retorna `404 Not Found`. Se a imagem removida era a principal e ainda restarem imagens, a primeira remanescente assume o papel de imagem principal.
4. **Visibilidade do Produto (`ativa`)**:
   - Drones marcados com `ativa = false` não são exibidos na vitrine pública do e-commerce, permanecendo visíveis apenas para consulta e reativação no painel administrativo.
5. **Filtros da Vitrine Pública**:
   - A listagem pública (`GET /drones`) aceita busca textual unificada via parâmetro `termo` (correspondência case-insensitive em `nome`, `modelo.nome` ou `marca.nome`), além dos filtros específicos (`nome`, `marca`, `modelo`).
   - As opções de alcance usam as faixas: acima de 50 m até 10 km, acima de 10 km até 20 km, acima de 20 km até 50 km e acima de 50 km.
   - As opções de autonomia usam as faixas: até 20 min, de 20 a 40 min e acima de 40 min.
   - Os filtros de câmera aceitam Full HD, 4K e estabilização de imagem; os recursos aceitam GPS, controle remoto e controle por aplicativo.
   - Quando várias opções da mesma categoria são selecionadas, basta o drone atender a uma delas (OU). Categorias diferentes e os limites de preço são combinados (E).
   - A listagem pública retorna somente drones ativos e aplica os filtros antes da paginação.
 6. **Ordenação da Gestão Administrativa**:
   - O endpoint administrativo `GET /drones/admin` aceita `ordenarPor` (`id`, `valor` ou `marca`) e `direcao` (`asc` ou `desc`).
   - A ordenação é aplicada pelo backend antes da paginação e valores fora das opções permitidas são rejeitados.

### 2.4 Fluxo de Campanhas Promocionais
1. Uma promoção possui `percentualDesconto`, `dataInicio` e `dataFim`.
2. A validação de vigência ocorre no momento da visualização (`DroneResponseEcommerceDTO` expõe `precoPromocional`, `percentualDesconto` e `nomePromocao` apenas enquanto vigente) e na montagem do pedido:
   $$\text{agora} \ge \text{dataInicio} \quad \text{e} \quad \text{agora} \le \text{dataFim}$$
3. Se a promoção estiver vigente:
   $$\text{precoFinal} = \text{precoOriginal} \times \left(1 - \frac{\text{percentualDesconto}}{100}\right)$$
4. Drones podem ser vinculados ou desvinculados de promoções pela administração a qualquer momento.

### 2.5 Carrinho de Compras (Frontend)
1. O carrinho é compartilhado entre catálogo, detalhes do drone e página `/carrinho`, e persiste no `localStorage` do navegador.
2. Cada drone aparece uma única vez no carrinho; adicionar novamente incrementa a quantidade e atualiza os dados do catálogo.
3. A quantidade deve ser inteira, positiva e não pode superar o estoque informado pelo catálogo no momento da adição. Produtos sem estoque não podem ser adicionados.
4. O subtotal é a soma de `preco * quantidade` dos itens. O carrinho não reserva estoque nem cria pedidos até o cliente autenticado iniciar o checkout; estoque e preços são revalidados no servidor ao criar o pedido.
5. A finalização é restrita a clientes autenticados; visitantes podem navegar e manter o carrinho local, mas precisam entrar para iniciar o checkout.
6. Cada carrinho persistido no navegador é isolado por identidade de usuário: visitantes usam um carrinho próprio, e usuários autenticados distintos não compartilham itens. A interface indica com cor e texto quando um drone já está no carrinho atual.
7. Ao adicionar um produto, o drawer lateral à direita é aberto automaticamente, desfoca o restante da tela e apresenta os itens, controles de quantidade, remoção, total e botão "Ir para o pagamento" que leva à rota `/carrinho`.

### 2.6 Fluxo de Montagem e Criação do Pedido
1. **Pré-requisitos do Cliente**:
   - O cliente deve estar autenticado (`Role: CLIENTE` ou `ADMIN`).
   - O cliente deve possuir `nomeCompleto`, `cpf` preenchido e pelo menos um endereço cadastrado.
2. **Composição dos Itens**:
   - O pedido deve conter pelo menos 1 item (`itens.size() >= 1`).
   - A quantidade de cada item deve ser um número inteiro maior que zero.
3. **Reserva e Baixa de Estoque**:
   - Os drones do pedido são bloqueados para escrita em ordem crescente de ID antes da validação, evitando venda simultânea acima do estoque.
   - Para cada item, o sistema consulta a `quantidadeDisponivel` do Drone no banco de dados.
   - Se $(\text{quantidadeDisponivel} - \text{item.quantidade}) < 0$, a transação é abortada e uma exceção é lançada informando o estoque insuficiente para o produto.
   - Havendo disponibilidade, a quantidade solicitada é debitada imediatamente do estoque do drone:
     $$\text{quantidadeDisponivel}_{\text{nova}} = \text{quantidadeDisponivel}_{\text{atual}} - \text{quantidadeItem}$$
4. **Congelamento do Preço Unitário**:
   - O preço unitário do item é calculado aplicando-se a promoção ativa (se houver) e gravado em `ItemPedido.precoUnitario`.
   - O valor do item passa a ser imutável, protegendo a compra contra oscilações de preço posteriores no catálogo.
5. **Snapshot do Endereço de Entrega e Cálculo de Frete**:
   - O checkout recebe o identificador de um endereço cadastrado, valida que pertence ao cliente autenticado (fluxo legado usa o endereço principal) e grava o snapshot (`rua`, `bairro`, `cidade`, `estado`, `cep`) no `Pedido`.
   - O frete é recalculado exclusivamente no servidor via `FreteService` a partir do CEP de destino e do peso total dos drones (`max(pesoDecolagem, 350g)` por unidade), oferecendo `ECONOMICO` (PAC) e `EXPRESSO` (SEDEX).
   - Pedidos cujo `subtotalItens` atingir o valor mínimo configurável (`app.frete.valor-frete-gratis`, padrão **R$ 5.000,00**) recebem **Frete Econômico grátis automaticamente**.
6. **Cupons de Desconto no Checkout (Concorrência e Mínimo Asaas)**:
   - Cupons acumulam sobre o subtotal já com `Promocao` vigente aplicada.
   - Cupons `PERCENTUAL` e `VALOR_FIXO` incidem apenas sobre `subtotalItens`; `FRETE_GRATIS` zera o frete `ECONOMICO` (rejeitado se já for grátis automático) ou concede desconto equivalente ao `ECONOMICO` na modalidade `EXPRESSO`.
   - O desconto é limitado automaticamente para preservar a cobrança mínima aceita pelo Asaas (`app.pagamento.valor-minimo-asaas`, padrão **R$ 5,00**).
   - A validação definitiva e o consumo do cupom ocorrem na mesma transação do pedido com lock pessimista (`SELECT ... FOR UPDATE` em `Cupom`), incrementando `usosAtuais` e registrando `CupomUso`.
7. **Status Inicial e Janela de Pagamento**:
   - O pedido é gravado com status inicial `StatusPedido.PENDENTE`, data/hora `dataPedido = LocalDateTime.now()`, prazo `expiraEm = dataPedido.plusHours(24)` e `valorTotal = subtotalItens - valorDesconto + valorFrete`.

### 2.7 Fluxo de Pagamento Real (Asaas Sandbox), Webhooks e Ciclo Logístico
1. **Múltiplas Tentativas (`1:N`) e Exclusividade de Tentativa Ativa**:
   - Um pedido pode possuir múltiplas tentativas de pagamento (`1:N`) enquanto permanecer `PENDENTE` dentro da janela de 24h, mas apenas uma tentativa ativa (`PROCESSANDO` ou `PENDENTE`) por vez.
   - Em retentativas (`POST /pedidos/{id}/pagamentos/retentar`), eventuais cobranças `PENDENTE` anteriores são canceladas no Asaas antes de gerar a nova tentativa.
2. **Validação de Valor**:
   - O valor da cobrança gerada deve ser estritamente idêntico ao `valorTotal` calculado do pedido.
3. **Criação 100% Assíncrona no Asaas (`pagamentos.processamento`)**:
   - `POST /pedidos/checkout` valida endereço, debita o estoque sincronamente (`FOR UPDATE`), grava o pedido e registra a tentativa com status `StatusPagamento.PROCESSANDO`, disparando o evento pós-commit para a fila `pagamentos.processamento`.
   - O consumer `ProcessarPagamentoConsumer` garante o cliente no Asaas (`asaasCustomerId`), cria a cobrança (`PIX` com QR Code + copia-e-cola, ou `CREDIT_CARD` com `invoiceUrl` hospedado — sem coletar dados sensíveis de cartão) e atualiza o pagamento para `PENDENTE`.
   - O cliente acompanha o status por `GET /pedidos/{id}/pagamento-atual`.
4. **Webhooks, Recusa, Janela de 24h e Sincronização (`pagamentos.webhooks`)**:
   - `POST /webhooks/asaas` valida o header `asaas-access-token` em tempo constante, enfileira na fila `pagamentos.webhooks` e responde `200 OK`.
   - Eventos de confirmação (`PAYMENT_RECEIVED` / `PAYMENT_CONFIRMED`) marcam o pagamento como `APROVADO`, o pedido como `PAGO` e disparam e-mail `PEDIDO_CONFIRMADO`.
   - Eventos de recusa/vencimento marcam a tentativa como `RECUSADO`, mantêm o pedido `PENDENTE` com janela de 24h (`expiraEm`), e disparam e-mail `PAGAMENTO_RECUSADO` com link para retentativa.
   - `POST /pedidos/{id}/pagamentos/sincronizar` consulta o status diretamente no Asaas para ambientes locais sem túnel de webhook.
5. **Expiração Automática (24h)**:
   - A rotina agendada `PedidoExpiracaoScheduler` cancela pedidos `PENDENTE` com `expiraEm` vencido, cancela cobranças abertas no Asaas (`EXPIRADO`), muda o pedido para `CANCELADO`, estorna o uso de cupom (quando aplicável) e publica em `estoque.estorno` + `notificacoes.email`.
6. **Ciclo Logístico (Admin)**:
   - Administradores avançam o pedido via `PATCH /pedidos/admin/{id}/status`: `PAGO` → `EM_SEPARACAO` → `ENVIADO` (com `codigoRastreio` opcional e e-mail `PEDIDO_ENVIADO`) → `ENTREGUE` (com e-mail `PEDIDO_ENTREGUE`).
7. **Impedimentos de Pagamento**:
   - Não é permitido pagar ou retentar um pedido cujo status não seja `PENDENTE` ou cujo prazo de 24h já tenha expirado.

### 2.8 Fluxo de Cancelamento, Estorno Financeiro e Estorno de Estoque
1. **Regras de Cancelamento**:
   - O cliente só pode solicitar cancelamento de seus próprios pedidos; administradores podem cancelar pedidos de qualquer cliente.
   - Pedidos já `CANCELADO`, `ENVIADO` ou `ENTREGUE` não podem ser cancelados.
2. **Ações Executadas no Cancelamento**:
   - Se o pedido estiver `PENDENTE`: cobranças ativas (`PROCESSANDO`/`PENDENTE`) são canceladas no Asaas e marcadas como `CANCELADO`.
   - Se o pedido estiver `PAGO` ou `EM_SEPARACAO`: se houver cobrança `APROVADO` vinculada ao Asaas (`asaasPaymentId`), o backend aciona o estorno financeiro real (`POST /payments/{id}/refund`) e marca o pagamento como `ESTORNADO`.
   - O status do pedido é alterado para `StatusPedido.CANCELADO`.
   - **Estorno Idempotente de Cupom**: caso o pedido tenha utilizado cupom (`CupomUso` com `estornado = false`), o registro é marcado como `estornado = true` e `Cupom.usosAtuais` é decrementado com lock pessimista (`FOR UPDATE`), devolvendo a cota global e do cliente (tanto em cancelamento manual quanto em expiração de 24h ou webhook `PAYMENT_REFUNDED`).
   - **Estorno Assíncrono e Idempotente de Estoque**: após o commit da transação (`AFTER_SUCCESS`), o sistema publica na fila `estoque.estorno` do RabbitMQ; o consumer verifica `EventoProcessado`, executa trava atômica condicional (`estoqueEstornado = true` onde `estoqueEstornado = false`), bloqueia os drones em ordem crescente de ID (`FOR UPDATE`) e devolve as unidades ao estoque:
     $$\text{drone.quantidadeDisponivel}_{\text{novo}} = \text{drone.quantidadeDisponivel} + \text{item.quantidade}$$
   - **Notificações por E-mail em HTML (Qute)**: criação de pedido, aprovação de pagamento, recusa de pagamento, envio, entrega, cancelamento/expiração e recuperação de senha publicam eventos pós-commit na fila `notificacoes.email`, com retry e encaminhamento para DLQ em falhas persistentes.

### 2.9 Fluxo de Avaliações e Favoritos
1. **Avaliações**:
   - O cliente deve estar autenticado.
   - A `nota` é de preenchimento obrigatório e deve ser um número inteiro no intervalo $[1, 5]$.
   - O `comentario` textual é opcional, limitado a até 1000 caracteres.
   - A data da avaliação é gerada automaticamente pelo backend (`LocalDateTime.now()`).
   - Apenas o autor da avaliação ou administradores podem editá-la ou excluí-la.
2. **Favoritos**:
   - O cliente autenticado pode marcar um drone como favorito (`POST /favoritos/{droneId}`).
   - Caso o item já esteja favoritado, o sistema preserva o registro existente sem duplicar.
   - A remoção de favoritos (`DELETE /favoritos/{droneId}`) remove a associação daquele usuário com o produto.

### 2.10 Relatórios Executivos e Dashboard Administrativo
1. **Autorização e Escopo**:
   - Os endpoints de relatórios (`GET /admin/relatorios/dashboard`, `GET /admin/relatorios/export/pdf` e `GET /admin/relatorios/export/csv/{tipo}`) são restritos exclusivamente ao perfil `ADMIN` (`@RolesAllowed("ADMIN")`).
2. **Critério Financeiro e Operacional**:
   - **Receita aprovada, pedidos pagos, ticket médio, Top Drones, Faturamento por Marca e Vendas por UF** consideram exclusivamente pedidos nos status `PAGO`, `EM_SEPARACAO`, `ENVIADO` e `ENTREGUE`, filtrados por `Pedido.dataPedido`.
   - Pedidos `PENDENTE` e `CANCELADO` não somam receita; a **taxa de cancelamento** é calculada como $\frac{\text{pedidos CANCELADO}}{\text{total de pedidos do período}} \times 100$.
   - **Pedidos aguardando envio** contabiliza o backlog operacional atual de pedidos `PAGO` e `EM_SEPARACAO` independentemente do filtro de datas, com drill-down direto para `/admin/pedidos?status=PAGO`.
3. **Filtros de Período e Comparativo**:
   - Presets suportados: `7D`, `30D` (padrão), `90D`, `12M`, `ALL` (todo o histórico) e `CUSTOM` (`dataInicio` e `dataFim` obrigatórios, validando `dataInicio <= dataFim`).
   - Exceto em `ALL`, os KPIs retornam comparativo automático contra o período imediatamente anterior de mesma duração. Quando a base anterior é zero e o valor atual é positivo, a variação percentual é `null` (apresentada como "Novo no período" na interface).
4. **Catálogo, Alertas de Estoque, Geografia e Promoções**:
   - **Top Drones**: ordenados por receita total no período (`topLimit` padrão `5`, intervalo `1..50`).
   - **Alertas de Estoque**: listam apenas drones ativos (`ativa = true`) com `quantidadeDisponivel <= limiteEstoqueBaixo` (padrão `5`, intervalo `0..1000`), classificados como `ESGOTADO` (`0`), `CRITICO` (`1–2`) ou `BAIXO` (`3..limite`).
   - **Vendas por UF**: agregadas pelo snapshot `Pedido.estadoEntrega` normalizado (ou `N/I` quando ausente).
   - **Promoções**: exibem campanhas com `dataFim >= agora`, classificadas em `VIGENTE` ou `AGENDADA`, com contagem de drones vinculados.
5. **Exportação PDF e CSV**:
   - **PDF executivo consolidado** (`GET /admin/relatorios/export/pdf`): gerado no backend com template XHTML Quarkus Qute (`templates/relatorios/dashboard-executivo.html`) e OpenHTMLToPDF na identidade visual Skyline Drones.
   - **CSV individual por tabela** (`GET /admin/relatorios/export/csv/{tipo}`, para `top-drones`, `faturamento-marcas`, `estoque-baixo`, `vendas-estados` e `promocoes`): exportado em `text/csv; charset=UTF-8` com BOM (`\uFEFF`), delimitador `;` (compatível com Excel pt-BR) e neutralização de fórmulas iniciadas por `=`, `+`, `-` ou `@`.

---

## 3. Resumo de Validações de Dados (Bean Validation)

| Campo / Entidade | Regra / Expressão Regular | Mensagem de Erro / Comportamento |
| :--- | :--- | :--- |
| `Usuario.nomeCompleto` | `^[\p{L} ]{2,100}$` | Deve conter apenas letras Unicode e espaços, entre 2 e 100 caracteres |
| `Usuario.email` | `@NotBlank`, `@Email` + padrão de domínio | Formato válido de email (ex: usuario@dominio.com); campo único |
| `Usuario.cpf` | `^(\d{3}\.\d{3}\.\d{3}-\d{2}\|\d{11})$` | CPF deve estar no formato XXX.XXX.XXX-XX ou conter 11 dígitos; único |
| `Fornecedor.cnpj` | `@NotBlank`, `@CNPJ` | Deve ser um CNPJ válido de acordo com o algoritmo de dígitos verificadores |
| `Fornecedor.nome` | `@Size(min = 3, max = 100)` | Nome da empresa deve ter entre 3 e 100 caracteres |
| `Endereco.cep` | `^\d{5}-?\d{3}$` | CEP deve estar no formato 00000-000 ou 00000000 |
| `Telefone.numero` | `^\(?\d{2}\)?\s?9?\d{4}-?\d{4}$` | Telefone com DDD e 8 ou 9 dígitos (ex: (63) 99999-9999) |
| `Drone.preco` | `preco > 0` | Preço de venda deve ser estritamente positivo |
| `Drone.quantidadeDisponivel` | `quantidadeDisponivel >= 0` | Quantidade em estoque não pode ser negativa |
| `DroneImage` | `count <= 5` por Drone | Limite máximo de 5 imagens por produto |
| `Avaliacao.nota` | `1 <= nota <= 5` | Nota de avaliação deve ser entre 1 e 5 estrelas |
| `Promocao.percentual` | `percentual > 0` e `<= 100` | Percentual de desconto deve ser entre 0% e 100% |
| `Cupom.codigo` | `@NotBlank`, `^[A-Za-z0-9_-]+$`, tamanho `[3, 40]` | Código único normalizado em maiúsculas |
| `Cupom.valorDesconto` | `PERCENTUAL`: `(0, 100]`; `VALOR_FIXO`: `> 0`; `FRETE_GRATIS`: `0` | Validado conforme `tipoDesconto`; `dataFim > dataInicio` |
