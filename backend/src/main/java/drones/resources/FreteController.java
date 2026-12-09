package drones.resources;

import drones.dto.frete.CalculoFreteRequestDTO;
import drones.dto.frete.CalculoFreteResponseDTO;
import drones.services.FreteServiceInterface;
import jakarta.annotation.security.PermitAll;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

@ApplicationScoped
@Path("/frete")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class FreteController {

    @Inject
    FreteServiceInterface freteService;

    @POST
    @Path("/calcular")
    @PermitAll
    public Response calcular(@Valid CalculoFreteRequestDTO dados) {
        CalculoFreteResponseDTO resultado = freteService.calcular(dados);
        return Response.ok(resultado).build();
    }
}
