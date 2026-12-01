package drones.dto.pedidos;

public record ItemPedidoResponseDTO(
    Long id,
    Long droneId,
    String droneNome,
    int quantidade,
    double precoUnitario,
    double subtotal
) {
}
