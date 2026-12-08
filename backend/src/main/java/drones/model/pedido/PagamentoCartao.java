package drones.model.pedido;

import jakarta.persistence.Entity;

@Entity
public class PagamentoCartao extends Pagamento {

    @Override
    public String getMetodo() {
        return "CARTAO";
    }
}
