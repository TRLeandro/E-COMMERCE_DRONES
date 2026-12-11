package drones.resources;

import java.util.List;

import drones.dto.PageResponse;

import drones.dto.drones.DroneCatalogFilters;
import drones.dto.drones.DroneRequestDTO;
import drones.dto.drones.DroneResponseDTO;
import drones.dto.drones.DroneResponseEcommerceDTO;
import drones.exception.ValidationException;
import drones.mapper.DroneMapper;
import drones.model.drones.Drone;
import drones.model.drones.DroneImage;
import drones.model.drones.DroneImageStorage;
import drones.services.DroneServiceInterface;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.annotation.security.PermitAll;
import jakarta.annotation.security.RolesAllowed;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.StreamingOutput;
import org.jboss.resteasy.reactive.RestForm;
import org.jboss.resteasy.reactive.multipart.FileUpload;

@ApplicationScoped
@Path("/drones")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class DroneController {

    @Inject
    DroneServiceInterface droneService;
    @Inject
    DroneImageStorage droneImageStorage;

    @POST
    @Path("/admin")
    @RolesAllowed("ADMIN")
    public Response salvar(@Valid DroneRequestDTO drone){
        if (drone == null) {
            throw new ValidationException("Dados do drone são obrigatórios");
        }
        Drone nova = droneService.criar(DroneMapper.toEntity(drone));
        DroneResponseDTO novaDTO = DroneMapper.toResponseDTO(nova);
        return Response.status(Response.Status.CREATED).entity(novaDTO).build();
    }

    @POST
    @Path("/admin/{id}/imagens")
    @RolesAllowed("ADMIN")
    @Consumes(MediaType.MULTIPART_FORM_DATA)
    public Response adicionarImagem(
            @PathParam("id") Long id,
            @RestForm("arquivo") FileUpload arquivo,
            @RestForm("principal") boolean principal,
            @RestForm("ordem") int ordem) {
        if (ordem < 0) {
            throw new ValidationException("A ordem da imagem deve ser zero ou maior", "ordem");
        }
        droneService.validarCapacidadeImagem(id);
        String chaveObjeto = droneImageStorage.salvar(id, arquivo);
        DroneImage novaImagem = new DroneImage();
        novaImagem.setCaminho(chaveObjeto);
        novaImagem.setPrincipal(principal);
        novaImagem.setOrdem(ordem);

        Drone droneAtualizado;
        try {
            droneAtualizado = droneService.adicionarImagem(id, novaImagem);
        } catch (RuntimeException e) {
            try {
                droneImageStorage.deletar(novaImagem.getCaminho());
            } catch (RuntimeException cleanupFailure) {
                e.addSuppressed(cleanupFailure);
            }
            throw e;
        }
        return Response.status(Response.Status.CREATED)
                .entity(DroneMapper.toResponseDTO(droneAtualizado))
                .build();
    }

    @DELETE
    @Path("/admin/{droneId}/imagens/{imagemId}")
    @RolesAllowed("ADMIN")
    public Response deletarImagem(
            @PathParam("droneId") Long droneId,
            @PathParam("imagemId") Long imagemId) {
        droneService.deletarImagem(droneId, imagemId);
        return Response.noContent().build();
    }

    @GET
    @Path("/imagens/{imagemId}/arquivo")
    @PermitAll
    @Produces(MediaType.APPLICATION_OCTET_STREAM)
    public Response buscarArquivoImagem(@PathParam("imagemId") Long imagemId) {
        DroneImage imagem = droneService.buscarImagem(imagemId);
        var conteudo = droneImageStorage.buscar(imagem.getCaminho());
        StreamingOutput stream = output -> {
            try (conteudo) {
                conteudo.stream().transferTo(output);
            }
        };
        Response.ResponseBuilder resposta = Response.ok(stream)
                .type(conteudo.contentType())
                .header("Content-Disposition", "inline");
        if (conteudo.contentLength() >= 0) {
            resposta.header("Content-Length", conteudo.contentLength());
        }
        return resposta.build();
    }

    @GET
    @Path("/admin")
    @RolesAllowed("ADMIN")
    public PageResponse<DroneResponseDTO> buscarPorTodos(
            @QueryParam("page") @DefaultValue("0") int page,
            @QueryParam("pageSize") @DefaultValue("10") int pageSize,
            @QueryParam("nome") String nome,
            @QueryParam("marca") String marca,
            @QueryParam("modelo") String modelo,
            @QueryParam("min") Double precoMin,
            @QueryParam("max") Double precoMax,
            @QueryParam("ordenarPor") @DefaultValue("id") String ordenarPor,
            @QueryParam("direcao") @DefaultValue("asc") String direcao){
        List<Drone> drones = droneService.buscarComFiltros(
                page, pageSize, nome, marca, modelo, precoMin, precoMax, ordenarPor, direcao);
        long totalItems = droneService.countComFiltros(nome, marca, modelo, precoMin, precoMax);
        return PageResponse.of(drones, page, pageSize, totalItems, DroneMapper::toResponseDTO);
    }

    @GET
    @PermitAll
    public PageResponse<DroneResponseEcommerceDTO> buscarPorTodosEcommerce(
            @QueryParam("page") @DefaultValue("0") int page,
            @QueryParam("pageSize") @DefaultValue("10") int pageSize,
            @QueryParam("nome") String nome,
            @QueryParam("marca") String marca,
            @QueryParam("modelo") String modelo,
            @QueryParam("termo") String termo,
            @QueryParam("min") Double precoMin,
            @QueryParam("max") Double precoMax,
            @QueryParam("alcance") List<String> alcances,
            @QueryParam("autonomia") List<String> autonomias,
            @QueryParam("camera") List<String> cameras,
            @QueryParam("possuiGPS") Boolean possuiGPS,
            @QueryParam("comControleRemoto") Boolean comControleRemoto,
            @QueryParam("controladoPorAplicativo") Boolean controladoPorAplicativo){
        DroneCatalogFilters filtros = new DroneCatalogFilters(
                nome, marca, modelo, precoMin, precoMax, alcances, autonomias, cameras,
                possuiGPS, comControleRemoto, controladoPorAplicativo, termo);
        List<Drone> drones = droneService.buscarCatalogo(page, pageSize, filtros);
        long totalItems = droneService.countCatalogo(filtros);
        return PageResponse.of(drones, page, pageSize, totalItems, DroneMapper::toResponseEcommerceDTO);
    }

    @GET
    @Path("/admin/{id}")
    @RolesAllowed("ADMIN")
    public Response buscarPorId(@PathParam("id") Long id){
        if (id == null || id <= 0) {
            throw new ValidationException("Id do drone é inválido", "id");
        }
        Drone droneEntity = droneService.buscarPorId(id);
        if (droneEntity == null) {
            throw new NotFoundException("Drone não encontrado");
        }
        DroneResponseDTO drone = DroneMapper.toResponseDTO(droneEntity);
        return Response.ok(drone).build();
    }

    @GET
    @Path("/{id}")
    @PermitAll
    public Response buscarPorIdEcommerce(@PathParam("id") Long id){
        if (id == null || id <= 0) {
            throw new ValidationException("Id do drone é inválido", "id");
        }
        Drone droneEntity = droneService.buscarPorId(id);
        if (droneEntity == null) {
            throw new NotFoundException("Drone não encontrado");
        }
        DroneResponseEcommerceDTO drone = DroneMapper.toResponseEcommerceDTO(droneEntity);
        return Response.ok(drone).build();
    }

    @GET
    @Path("/admin/nomes/{nome}")
    @RolesAllowed("ADMIN")
    public Response buscarPorNome(@PathParam("nome") String nome){
        if (nome == null || nome.isBlank()) {
            throw new ValidationException("Nome do drone é obrigatório", "nome");
        }
        Drone droneEntity = droneService.buscarPorNome(nome);
        if (droneEntity == null) {
            throw new NotFoundException("Drone não encontrado");
        }
        DroneResponseDTO drone = DroneMapper.toResponseDTO(droneEntity);
        return Response.ok(drone).build();
    }

    @GET
    @Path("/nome/{nome}")
    @PermitAll
    public Response buscarPorNomeEcommerce(@PathParam("nome") String nome){
        if (nome == null || nome.isBlank()) {
            throw new ValidationException("Nome do drone é obrigatório", "nome");
        }
        Drone droneEntity = droneService.buscarPorNome(nome);
        if (droneEntity == null) {
            throw new NotFoundException("Drone não encontrado");
        }
        DroneResponseEcommerceDTO drone = DroneMapper.toResponseEcommerceDTO(droneEntity);
        return Response.ok(drone).build();
    }

    @GET
    @Path("/marcas/{marca}")
    @PermitAll
    public PageResponse<DroneResponseEcommerceDTO> buscarPorMarcaEcommerce(@QueryParam("page") @DefaultValue("0") int page,
                                    @QueryParam("pageSize") @DefaultValue("10") int pageSize, @PathParam("marca") String marca){
        if (marca == null || marca.isBlank()) {
            throw new ValidationException("Marca do drone é obrigatória", "marca");
        }
        List<Drone> drones = droneService.buscarPorMarca(page, pageSize, marca);
        long totalItems = droneService.countMarcas(marca);
        return PageResponse.of(drones, page, pageSize, totalItems, DroneMapper::toResponseEcommerceDTO);
    }

    @GET
    @Path("/modelos/{modelo}")
    @PermitAll
    public PageResponse<DroneResponseEcommerceDTO> buscarPorModeloEcommerce(@QueryParam("page") @DefaultValue("0") int page,
                                    @QueryParam("pageSize") @DefaultValue("10") int pageSize,@PathParam("modelo") String modelo){
        if (modelo == null || modelo.isBlank()) {
            throw new ValidationException("Modelo do drone é obrigatório", "modelo");
        }
        List<Drone> drones = droneService.buscarPorModelo(page, pageSize, modelo);
        long totalItems = droneService.countModelos(modelo);
        return PageResponse.of(drones, page, pageSize, totalItems, DroneMapper::toResponseEcommerceDTO);
    }

    @GET
    @Path("/preco/")
    @PermitAll
    public PageResponse<DroneResponseEcommerceDTO> buscarPorPrecoEcommerce(@QueryParam("page") @DefaultValue("0") int page,
                                    @QueryParam("pageSize") @DefaultValue("10") int pageSize, @QueryParam("min") Double precoMin, @QueryParam("max") Double precoMax){
        if (precoMin == null || precoMax == null) {
            throw new ValidationException("Preço mínimo e máximo são obrigatórios", "precoMin/precoMax");
        }
        List<Drone> drones = droneService.buscarPorPreco(page, pageSize, precoMin, precoMax);
        long totalItems = droneService.countPreco(precoMin, precoMax);
        return PageResponse.of(drones, page, pageSize, totalItems, DroneMapper::toResponseEcommerceDTO);
    }

    @Transactional
    @DELETE
    @Path("/admin/{id}")
    @RolesAllowed("ADMIN")
    public Response deletar(@PathParam("id") Long id){
        if (id == null) {
            throw new ValidationException("Id do drone é obrigatório", "id");
        }
        Drone drone = droneService.buscarPorId(id);
        if (drone == null) {
            throw new NotFoundException("Drone não encontrado");
        }
        if (droneService.deletar(id)){
            return Response.status(Response.Status.NO_CONTENT).build();
        }
        throw new ValidationException("Não foi possível excluir o drone", "id");
    }

    @Transactional
    @PUT
    @Path("/admin/{id}")
    @RolesAllowed("ADMIN")
    public Response alterar(@PathParam("id") Long id, @Valid DroneRequestDTO dados){
        if (id == null) {
            throw new ValidationException("Id do drone é obrigatório", "id");
        }
        if (dados == null) {
            throw new ValidationException("Dados do drone são obrigatórios");
        }
        Drone atualizada = droneService.atualizar(id, DroneMapper.toEntity(dados));
        if (atualizada == null) {
            throw new NotFoundException("Drone não encontrado");
        }
        DroneResponseDTO atualizadaDTO = DroneMapper.toResponseDTO(atualizada);
        return Response.ok(atualizadaDTO).build();
    }
    
}