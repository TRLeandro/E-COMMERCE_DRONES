package drones.resources;

import java.util.List;

import drones.dto.PageResponse;
import drones.dto.cupom.AlterarAtivoCupomDTO;
import drones.dto.cupom.CupomRequestDTO;
import drones.dto.cupom.CupomResponseDTO;
import drones.dto.cupom.ValidarCupomRequestDTO;
import drones.dto.cupom.ValidarCupomResponseDTO;
import drones.exception.ValidationException;
import drones.mapper.CupomMapper;
import drones.model.cupom.Cupom;
import drones.security.AuthenticatedUserResolver;
import drones.services.CupomServiceInterface;
import jakarta.annotation.security.RolesAllowed;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PATCH;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

@ApplicationScoped
@Path("/cupons")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class CupomController {

    @Inject
    CupomServiceInterface cupomService;

    @Inject
    AuthenticatedUserResolver authenticatedUserResolver;

    @GET
    @Path("/admin")
    @RolesAllowed("ADMIN")
    public PageResponse<CupomResponseDTO> listarTodos(
            @QueryParam("page") @DefaultValue("0") int page,
            @QueryParam("pageSize") @DefaultValue("10") int pageSize,
            @QueryParam("termo") String termo) {
        List<Cupom> cupons = cupomService.buscarTodos(page, pageSize, termo);
        long total = cupomService.count(termo);
        return PageResponse.of(cupons, page, pageSize, total, CupomMapper::toResponseDTO);
    }

    @GET
    @Path("/admin/{id}")
    @RolesAllowed("ADMIN")
    public Response buscarPorId(@PathParam("id") Long id) {
        return Response.ok(CupomMapper.toResponseDTO(cupomService.buscarPorId(id))).build();
    }

    @POST
    @Path("/admin")
    @RolesAllowed("ADMIN")
    public Response criar(@Valid CupomRequestDTO dados) {
        if (dados == null) {
            throw new ValidationException("Dados do cupom são obrigatórios");
        }
        Cupom criado = cupomService.criar(CupomMapper.toEntity(dados));
        return Response.status(Response.Status.CREATED)
                .entity(CupomMapper.toResponseDTO(criado))
                .build();
    }

    @PUT
    @Path("/admin/{id}")
    @RolesAllowed("ADMIN")
    public Response atualizar(@PathParam("id") Long id, @Valid CupomRequestDTO dados) {
        if (dados == null) {
            throw new ValidationException("Dados do cupom são obrigatórios");
        }
        Cupom atualizado = cupomService.atualizar(id, CupomMapper.toEntity(dados));
        return Response.ok(CupomMapper.toResponseDTO(atualizado)).build();
    }

    @PATCH
    @Path("/admin/{id}/ativo")
    @RolesAllowed("ADMIN")
    public Response alternarAtivo(@PathParam("id") Long id, @Valid AlterarAtivoCupomDTO dados) {
        if (dados == null || dados.ativo() == null) {
            throw new ValidationException("O campo ativo é obrigatório", "ativo");
        }
        Cupom atualizado = cupomService.alternarAtivo(id, dados.ativo());
        return Response.ok(CupomMapper.toResponseDTO(atualizado)).build();
    }

    @DELETE
    @Path("/admin/{id}")
    @RolesAllowed("ADMIN")
    public Response deletar(@PathParam("id") Long id) {
        cupomService.deletar(id);
        return Response.noContent().build();
    }

    @POST
    @Path("/validar")
    @RolesAllowed({"CLIENTE", "ADMIN"})
    public Response validar(@Valid ValidarCupomRequestDTO dados) {
        String login = authenticatedUserResolver.getLogin();
        ValidarCupomResponseDTO resultado = cupomService.validarPrevia(dados, login);
        return Response.ok(resultado).build();
    }
}
