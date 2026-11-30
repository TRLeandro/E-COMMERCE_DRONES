package drones.services;

import java.time.LocalDateTime;
import java.util.List;

import drones.dto.fornecedores.EnderecoRequestClienteDTO;
import drones.dto.fornecedores.EnderecoResponseClienteDTO;
import drones.dto.usuarios.AlterarSenhaClienteDTO;
import drones.dto.usuarios.ClienteRequestCompletoDTO;
import drones.dto.usuarios.ClienteRequestSimplesDTO;
import drones.dto.usuarios.ClienteResponseCompletoDTO;
import drones.dto.usuarios.ResetarSenhaDTO;
import drones.exception.ValidationException;
import drones.mapper.ClienteMapper;
import drones.mapper.EnderecoMapper;
import drones.messaging.dto.EmailNotificacaoMessage;
import drones.messaging.event.EmailNotificacaoEvent;
import drones.model.fornecedor.Endereco;
import drones.model.fornecedor.Cidade;
import drones.model.fornecedor.Estado;
import drones.model.usuario.Perfil;
import drones.model.usuario.TokenResetarSenha;
import drones.model.usuario.Usuario;
import drones.repository.EnderecoRepository;
import drones.repository.CidadeRepository;
import drones.repository.EstadoRepository;
import drones.repository.UsuarioRepository;
import drones.repository.tokenRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Event;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.eclipse.microprofile.config.inject.ConfigProperty;

@ApplicationScoped
public class ClienteService implements ClienteServiceInterface {
    
    @Inject
    AdminServiceInterface usuarioService;

    @Inject
    UsuarioRepository usuarioRepository;

    @Inject
    KeycloakIdentityProvider keycloakIdentityProvider;

    @Inject
    tokenRepository tokenRepository;

    @Inject
    Event<EmailNotificacaoEvent> emailNotificacaoEvent;

    @ConfigProperty(name = "app.frontend.url", defaultValue = "http://localhost:4200")
    String frontendUrl;

    @Inject
    EnderecoRepository enderecoRepository;

    @Inject
    CidadeRepository cidadeRepository;

    @Inject
    EstadoRepository estadoRepository;

    @Override
    @Transactional
    public Usuario criar(ClienteRequestSimplesDTO dto) {
        Usuario usuario = ClienteMapper.toEntitySimples(dto);
        usuario.setPerfil(Perfil.CLIENTE);
        return usuarioService.criar(usuario, dto.senha());
    }

    @Override
    @Transactional
    public ClienteResponseCompletoDTO atualizar(String login, ClienteRequestCompletoDTO dto) {
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }

        Usuario cliente = usuarioService.buscarPorLogin(login);
        if (cliente == null) {
            throw new ValidationException("Usuário não encontrado");
        }

        cliente = ClienteMapper.updateEntityCompleto(cliente, dto);
        if (cliente.getKeycloakId() != null && !cliente.getKeycloakId().isBlank()) {
            keycloakIdentityProvider.updateUserProfile(
                    cliente.getKeycloakId(),
                    cliente.getNomeCompleto(),
                    cliente.getEmail()
            );
        }

        return ClienteMapper.toResponseCompletoDTO(cliente);
    }
    @Override
    public ClienteResponseCompletoDTO obterDados(String login) {
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }

        Usuario cliente = usuarioRepository.findByLogin(login)
        .orElseThrow(()-> new RuntimeException("Usuário não encontrado"));

        return ClienteMapper.toResponseCompletoDTO(cliente);
        
        
    }

    @Override
    @Transactional
    public void alterarSenha(String login, AlterarSenhaClienteDTO dto) {
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }
        if (dto == null) {
            throw new ValidationException("Dados de alteração de senha inválidos");
        }
        if (dto.senhaAtual() == null || dto.senhaAtual().isBlank()) {
            throw new ValidationException("Senha atual não pode estar vazia");
        }
        if (dto.novaSenha() == null || dto.novaSenha().isBlank()) {
            throw new ValidationException("Nova senha não pode estar vazia");
        }

        Usuario cliente = usuarioService.buscarPorLogin(login);
        if (cliente == null) {
            throw new ValidationException("Usuário não encontrado");
        }

        if (!keycloakIdentityProvider.verifyCredentials(login, dto.senhaAtual())) {
            throw new ValidationException("Senha atual está incorreta", "senhaAtual");
        }

        String keycloakId = resolverKeycloakId(cliente);
        keycloakIdentityProvider.updatePassword(keycloakId, dto.novaSenha());
    }

    @Override
    @Transactional
    public void enviarRecuperacao( String email) {
        
        if (email == null || email.isBlank()) {
            throw new ValidationException("Email não informado");
        }

        Usuario usuario = usuarioRepository.findByEmail(email);

        if (usuario == null) {
            throw new ValidationException("Email não encontrado");
        }

        String token = GerarToken.gerarToken();

        TokenResetarSenha reset = new TokenResetarSenha();
        reset.setToken(token);
        reset.setUsuario(usuario);
        reset.setUsado(false);
        reset.setExpiracao(LocalDateTime.now().plusMinutes(30));

        tokenRepository.persist(reset);
        emailNotificacaoEvent.fire(new EmailNotificacaoEvent(
                EmailNotificacaoMessage.recuperacaoSenha(
                        usuario.getEmail(),
                        usuario.getNomeCompleto(),
                        token,
                        frontendUrl + "/resetar-senha")));
    }

    @Override
    @Transactional
    public void resetarSenha(ResetarSenhaDTO dto) {
        if (dto == null) {
            throw new ValidationException("Dados de redefinição de senha inválidos");
        }
        if (dto.token() == null || dto.token().isBlank()) {
            throw new ValidationException("Token de redefinição não informado");
        }
        if (dto.novaSenha() == null || dto.novaSenha().isBlank()) {
            throw new ValidationException("Nova senha não pode estar vazia");
        }

        TokenResetarSenha reset = tokenRepository.findByToken(dto.token());
        if (reset == null) {
            throw new ValidationException("Token inválido");
        }

        if (reset.isUsado()) {
            throw new ValidationException("Token já utilizado");
        }

        if (reset.getExpiracao().isBefore(LocalDateTime.now())) {
            throw new ValidationException("Token expirado");
        }

        Usuario usuario = reset.getUsuario();
        String keycloakId = resolverKeycloakId(usuario);
        keycloakIdentityProvider.updatePassword(keycloakId, dto.novaSenha());
        reset.setUsado(true);
    }

    private String resolverKeycloakId(Usuario usuario) {
        if (usuario.getKeycloakId() != null && !usuario.getKeycloakId().isBlank()) {
            return usuario.getKeycloakId();
        }
        String keycloakId = keycloakIdentityProvider.findUserIdByUsername(usuario.getLogin())
                .orElseThrow(() -> new ValidationException("Usuário não encontrado no provedor de identidade"));
        usuario.setKeycloakId(keycloakId);
        return keycloakId;
    }

    @Override
    public List<EnderecoResponseClienteDTO> listarEnderecos(String login) {
        return listarEnderecos(login, 0, 10);
    }

    @Override
    public List<EnderecoResponseClienteDTO> listarEnderecos(String login, int page, int pageSize) {
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }
        Usuario cliente = usuarioService.buscarPorLogin(login);
        if (cliente == null) {
            throw new ValidationException("Usuário não encontrado");
        }
        return cliente.getEnderecos().stream()
                .skip((long) page * pageSize)
                .limit(pageSize)
                .map(EnderecoMapper::toResponseEnderecoClienteDTO)
                .toList();
    }

    @Override
    public long countEnderecos(String login) {
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }
        Usuario cliente = usuarioService.buscarPorLogin(login);
        if (cliente == null) {
            throw new ValidationException("Usuário não encontrado");
        }
        return cliente.getEnderecos().size();
    }




    @Override
    @Transactional
    public EnderecoResponseClienteDTO adicionarEndereco(String login, EnderecoRequestClienteDTO dto) {
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }
        if (dto == null) {
            throw new ValidationException("Dados do endereço inválidos");
        }
        Usuario cliente = usuarioService.buscarPorLogin(login);
        if (cliente == null) {
            throw new ValidationException("Usuário não encontrado");
        }
        List<Endereco> enderecos = cliente.getEnderecos();
        if(dto.principal() == false && enderecos.isEmpty()) {
            throw new ValidationException("O primeiro endereço adicionado deve ser o principal");
        }

        if(dto.principal() == true) {
            enderecos.forEach(endereco -> endereco.setPrincipal(false));
        }
        Endereco endereco = EnderecoMapper.toEntityEnderecoCliente(dto);
        resolverCidade(endereco);
        enderecos.add(endereco);
        cliente.setEnderecos(enderecos);
        usuarioRepository.flush();
        endereco = cliente.getEnderecos().get(cliente.getEnderecos().size() - 1);
        return EnderecoMapper.toResponseEnderecoClienteDTO(endereco);
        }
    
    @Override
    @Transactional
    public void removerEndereco(String login, Long enderecoId) {
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }
        if (enderecoId == null) {
            throw new ValidationException("Endereço não informado");
        }
        Usuario cliente = usuarioService.buscarPorLogin(login);
        if (cliente == null) {
            throw new ValidationException("Usuário não encontrado");
        }
        List<Endereco> enderecos = cliente.getEnderecos();
        enderecos.removeIf(endereco -> endereco.getId().equals(enderecoId));
        cliente.setEnderecos(enderecos);
        usuarioRepository.persist(cliente);
    }

    @Override
    @Transactional
    public EnderecoResponseClienteDTO editarEndereco(String login, Long enderecoId, EnderecoRequestClienteDTO dto) {
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }
        if (dto == null) {
            throw new ValidationException("Dados do endereço inválidos");
        }
        Usuario cliente = usuarioService.buscarPorLogin(login);
        if (cliente == null) {
            throw new ValidationException("Usuário não encontrado");
        }
        List<Endereco> enderecos = cliente.getEnderecos();
        Endereco endereco = enderecos.stream()
                .filter(e -> e.getId().equals(enderecoId))
                .findFirst()
                .orElseThrow(() -> new ValidationException("Endereço não encontrado"));
        endereco.setRua(dto.rua());
        Endereco enderecoAtualizado = EnderecoMapper.toEntityEnderecoCliente(dto);
        resolverCidade(enderecoAtualizado);
        endereco.setCidade(enderecoAtualizado.getCidade());
        endereco.setBairro(dto.bairro());
        endereco.setCep(dto.cep());
        endereco.setPrincipal(dto.principal());
        endereco.setRua(dto.rua());
        if(dto.principal() == true) {
            enderecos.forEach(e -> {
                if (!e.getId().equals(enderecoId)) {
                    e.setPrincipal(false);
        }
            });
        }
        return EnderecoMapper.toResponseEnderecoClienteDTO(endereco);
    }

    private void resolverCidade(Endereco endereco) {
        if (endereco == null || endereco.getCidade() == null
                || endereco.getCidade().getEstado() == null) {
            return;
        }

        Cidade cidadeInformada = endereco.getCidade();
        Estado estado = estadoRepository.findByNome(cidadeInformada.getEstado().getNome());
        if (estado == null) {
            estado = cidadeInformada.getEstado();
            estadoRepository.salvar(estado);
        }

        Cidade cidade = cidadeRepository.findByNomeAndEstado(cidadeInformada.getNome(), estado.getId());
        if (cidade == null) {
            cidadeInformada.setEstado(estado);
            cidadeRepository.salvar(cidadeInformada);
            cidade = cidadeInformada;
        }

        endereco.setCidade(cidade);
    }

    @Override
    public EnderecoResponseClienteDTO obterEnderecoPrincipal(String login) {
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }
        Usuario cliente = usuarioService.buscarPorLogin(login);
        if (cliente == null) {
            throw new ValidationException("Usuário não encontrado");
        }
        Endereco enderecoPrincipal = cliente.getEnderecos().stream()
                .filter(Endereco::isPrincipal)
                .findFirst()
                .orElseThrow(() -> new ValidationException("Endereço principal não encontrado"));
        return EnderecoMapper.toResponseEnderecoClienteDTO(enderecoPrincipal);
    }
}
