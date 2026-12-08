package drones.resources;

import jakarta.annotation.security.RolesAllowed;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.PATCH;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import java.util.List;
import java.util.Locale;

import drones.dto.PageResponse;
import drones.dto.pedidos.AtualizarStatusPedidoRequestDTO;
import drones.dto.pedidos.CheckoutRequestDTO;
import drones.dto.pedidos.PedidoRequestDTO;
import drones.dto.pedidos.PedidoResponseAnaliseAdminDTO;
import drones.dto.pedidos.PedidoResponseDTO;
import drones.dto.pedidos.RetentarPagamentoRequestDTO;
import drones.exception.ValidationException;
import drones.mapper.PedidoMapper;
import drones.model.pedido.Pagamento;
import drones.model.pedido.Pedido;
import drones.model.pedido.StatusPedido;
import drones.model.usuario.Usuario;
import drones.security.AuthenticatedUserResolver;
import drones.services.AdminServiceInterface;
import drones.services.CheckoutServiceInterface;
import drones.services.PagamentoOrquestracaoServiceInterface;
import drones.services.PedidoService;

@ApplicationScoped
@Path("/pedidos")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class PedidoController {

    @Inject
    PedidoService pedidoService;

    @Inject
    CheckoutServiceInterface checkoutService;

    @Inject
    PagamentoOrquestracaoServiceInterface pagamentoOrquestracaoService;

    @Inject
    AuthenticatedUserResolver authenticatedUserResolver;

    @Inject
    AdminServiceInterface usuarioService;

    @POST
    @Path("/checkout")
    @RolesAllowed({"CLIENTE", "ADMIN"})
    public Response finalizarCheckout(@Valid CheckoutRequestDTO dados) {
        String login = authenticatedUserResolver.getLogin();
        return Response.status(Response.Status.CREATED)
                .entity(checkoutService.finalizar(dados, login))
                .build();
    }

    @POST
    @RolesAllowed({"CLIENTE", "ADMIN"})
    @Transactional
    public Response criar(@Valid PedidoRequestDTO dto) {
        if (dto == null) {
            throw new ValidationException("Dados do pedido são obrigatórios");
        }

        String login = authenticatedUserResolver.getLogin();
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }

        Usuario usuario = usuarioService.buscarPorLogin(login);
        if (usuario == null) {
            throw new NotFoundException("Usuário não encontrado");
        }

        Pedido pedido = PedidoMapper.toEntity(dto);
        Pedido pedidoCriado = pedidoService.criar(usuario, pedido);

        return Response.status(Response.Status.CREATED)
                .entity(PedidoMapper.toResponseDTO(pedidoCriado))
                .build();
    }

    @GET
    @Path("/admin")
    @RolesAllowed("ADMIN")
    @Transactional
    public PageResponse<PedidoResponseDTO> listarTodos(
            @QueryParam("page") @DefaultValue("0") int page,
            @QueryParam("pageSize") @DefaultValue("10") int pageSize,
            @QueryParam("status") String status) {
        List<Pedido> pedidos = pedidoService.buscarTodos(page, pageSize, status);
        long totalItems = pedidoService.count(status);
        return PageResponse.of(pedidos, page, pageSize, totalItems, PedidoMapper::toResponseDTO);
    }

    @GET
    @RolesAllowed({"ADMIN", "CLIENTE"})
    @Transactional
    public PageResponse<PedidoResponseDTO> listarTodosEcommerce(
            @QueryParam("page") @DefaultValue("0") int page,
            @QueryParam("pageSize") @DefaultValue("10") int pageSize) {
        String login = authenticatedUserResolver.getLogin();
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }

        Usuario usuario = usuarioService.buscarPorLogin(login);
        if (usuario == null) {
            throw new NotFoundException("Usuário não encontrado");
        }

        List<Pedido> pedidos = pedidoService.buscarPorUsuarioId(usuario.getId(), page, pageSize);
        long totalItems = pedidoService.countPorUsuarioId(usuario.getId());
        return PageResponse.of(pedidos, page, pageSize, totalItems, PedidoMapper::toResponseDTO);
    }

    @GET
    @Path("/admin/{id}")
    @RolesAllowed("ADMIN")
    @Transactional
    public Response obterPorId(@PathParam("id") Long id) {
        if (id == null || id <= 0) {
            throw new ValidationException("Id do pedido inválido", "id");
        }
        Pedido pedido = pedidoService.buscarPorId(id);
        if (pedido == null) {
            throw new NotFoundException("Pedido não encontrado");
        }
        return Response.ok(PedidoMapper.toResponseDTO(pedido)).build();
    }

    @GET
    @Path("/{id}")
    @RolesAllowed({"ADMIN", "CLIENTE"})
    @Transactional
    public Response obterPorIdEcommerce(@PathParam("id") Long id) {
        if (id == null || id <= 0) {
            throw new ValidationException("Id do pedido inválido", "id");
        }

        String login = authenticatedUserResolver.getLogin();
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }

        Pedido pedido = pedidoService.buscarPorId(id);
        if (pedido == null) {
            throw new NotFoundException("Pedido não encontrado");
        }

        boolean isAdmin = authenticatedUserResolver.hasRole("ADMIN");
        if (!isAdmin && (pedido.getUsuario() == null || !pedido.getUsuario().getLogin().equals(login))) {
            throw new NotFoundException("Pedido não encontrado");
        }

        return Response.ok(PedidoMapper.toResponseDTO(pedido)).build();
    }

    @GET
    @Path("/admin/usuario/{usuarioId}")
    @RolesAllowed("ADMIN")
    @Transactional
    public PageResponse<PedidoResponseDTO> listarPedidosPorUsuario(
            @QueryParam("page") @DefaultValue("0") int page,
            @QueryParam("pageSize") @DefaultValue("10") int pageSize,
            @PathParam("usuarioId") Long usuarioId) {
        if (usuarioId == null || usuarioId <= 0) {
            throw new ValidationException("Id do usuário inválido", "usuarioId");
        }

        List<Pedido> pedidos = pedidoService.buscarPorUsuarioId(usuarioId, page, pageSize);
        long totalItems = pedidoService.countPorUsuarioId(usuarioId);
        return PageResponse.of(pedidos, page, pageSize, totalItems, PedidoMapper::toResponseDTO);
    }

    @DELETE
    @Path("/admin/{id}")
    @RolesAllowed("ADMIN")
    @Transactional
    public Response deletar(@PathParam("id") Long id) {
        if (id == null || id <= 0) {
            throw new ValidationException("Id do pedido inválido", "id");
        }

        String login = authenticatedUserResolver.getLogin();
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado", "login");
        }

        if (pedidoService.deletar(id, login)) {
            return Response.status(Response.Status.NO_CONTENT).build();
        }
        throw new NotFoundException("Pedido não encontrado");
    }

    @PATCH
    @Path("/{id}/cancelar")
    @RolesAllowed({"ADMIN", "CLIENTE"})
    @Transactional
    public Response cancelar(@PathParam("id") Long id) {
        if (id == null || id <= 0) {
            throw new ValidationException("Id do pedido inválido", "id");
        }

        String login = authenticatedUserResolver.getLogin();
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }

        boolean isAdmin = authenticatedUserResolver.hasRole("ADMIN");
        Pedido pedido = pedidoService.cancelar(id, login, isAdmin);
        if (pedido == null) {
            throw new NotFoundException("Pedido não encontrado");
        }

        return Response.ok(PedidoMapper.toResponseDTO(pedido)).build();
    }

    @PATCH
    @Path("/admin/{id}/status")
    @RolesAllowed("ADMIN")
    @Transactional
    public Response atualizarStatusLogistico(
            @PathParam("id") Long id,
            @Valid AtualizarStatusPedidoRequestDTO dto) {
        if (id == null || id <= 0) {
            throw new ValidationException("Id do pedido inválido", "id");
        }
        StatusPedido novoStatus;
        try {
            novoStatus = StatusPedido.valueOf(dto.statusPedido().trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new ValidationException(
                    "Status inválido. Valores permitidos para avanço logístico: EM_SEPARACAO, ENVIADO, ENTREGUE",
                    "statusPedido");
        }

        Pedido atualizado = pedidoService.atualizarStatusLogistico(id, novoStatus, dto.codigoRastreio());
        return Response.ok(PedidoMapper.toResponseDTO(atualizado)).build();
    }

    @GET
    @Path("/{id}/pagamento-atual")
    @RolesAllowed({"ADMIN", "CLIENTE"})
    @Transactional
    public Response obterPagamentoAtual(@PathParam("id") Long id) {
        String login = authenticatedUserResolver.getLogin();
        boolean isAdmin = authenticatedUserResolver.hasRole("ADMIN");
        Pagamento pagamento = pagamentoOrquestracaoService.obterPagamentoAtual(id, login, isAdmin);
        return Response.ok(PedidoMapper.toPagamentoResumoDTO(pagamento)).build();
    }

    @POST
    @Path("/{id}/pagamentos/retentar")
    @RolesAllowed({"ADMIN", "CLIENTE"})
    @Transactional
    public Response retentarPagamento(
            @PathParam("id") Long id,
            @Valid RetentarPagamentoRequestDTO dto) {
        String login = authenticatedUserResolver.getLogin();
        boolean isAdmin = authenticatedUserResolver.hasRole("ADMIN");
        Pagamento pagamento = pagamentoOrquestracaoService.retentarPagamento(
                id,
                dto.metodoPagamento(),
                login,
                isAdmin);
        return Response.status(Response.Status.CREATED)
                .entity(PedidoMapper.toPagamentoResumoDTO(pagamento))
                .build();
    }

    @POST
    @Path("/{id}/pagamentos/sincronizar")
    @RolesAllowed({"ADMIN", "CLIENTE"})
    @Transactional
    public Response sincronizarPagamento(@PathParam("id") Long id) {
        String login = authenticatedUserResolver.getLogin();
        boolean isAdmin = authenticatedUserResolver.hasRole("ADMIN");
        Pedido pedido = pagamentoOrquestracaoService.sincronizarStatusComGateway(id, login, isAdmin);
        return Response.ok(PedidoMapper.toResponseDTO(pedido)).build();
    }

    @GET
    @Path("/status/{status}")
    @RolesAllowed({"ADMIN", "CLIENTE"})
    @Transactional
    public PageResponse<PedidoResponseDTO> listarPedidosPorStatus(
            @QueryParam("page") @DefaultValue("0") int page,
            @QueryParam("pageSize") @DefaultValue("10") int pageSize,
            @PathParam("status") String status) {
        if (status == null || status.isBlank()) {
            throw new ValidationException("Status do pedido é obrigatório", "status");
        }

        String login = authenticatedUserResolver.getLogin();
        if (login == null || login.isBlank()) {
            throw new ValidationException("Usuário não autenticado");
        }

        List<Pedido> pedidos = pedidoService.findByStatus(status, login, page, pageSize);
        long totalItems = pedidoService.countByStatus(status, login);
        return PageResponse.of(pedidos, page, pageSize, totalItems, PedidoMapper::toResponseDTO);
    }

    @GET
    @Path("/admin/pendentes")
    @RolesAllowed("ADMIN")
    @Transactional
    public PageResponse<PedidoResponseAnaliseAdminDTO> listarPedidosPendentes(
            @QueryParam("page") @DefaultValue("0") int page,
            @QueryParam("pageSize") @DefaultValue("10") int pageSize) {
        List<Pedido> pedidos = pedidoService.listarPedidosPendentes(page, pageSize);
        long totalItems = pedidoService.countPedidosPendentes();
        return PageResponse.of(pedidos, page, pageSize, totalItems, PedidoMapper::toResponseAnaliseAdminDTO);
    }
}
