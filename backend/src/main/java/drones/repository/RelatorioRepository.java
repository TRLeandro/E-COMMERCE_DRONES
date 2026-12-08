package drones.repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import drones.model.pedido.StatusPedido;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;

@ApplicationScoped
public class RelatorioRepository {

    public static final List<StatusPedido> STATUS_PAGOS = List.of(
            StatusPedido.PAGO,
            StatusPedido.EM_SEPARACAO,
            StatusPedido.ENVIADO,
            StatusPedido.ENTREGUE
    );

    @Inject
    EntityManager entityManager;

    public record ResumoPedidosRow(
            long totalPedidos,
            long pedidosPagos,
            double faturamentoAprovado,
            long pedidosCancelados
    ) {
    }

    public record BacklogEnvioRow(
            long pagosAguardandoSeparacao,
            long emSeparacao
    ) {
        public long totalAguardandoEnvio() {
            return pagosAguardandoSeparacao + emSeparacao;
        }
    }

    public record TopDroneRow(
            Long droneId,
            String droneNome,
            String marcaNome,
            long unidadesVendidas,
            double receitaTotal
    ) {
    }

    public record FaturamentoMarcaRow(
            Long marcaId,
            String marcaNome,
            long quantidadePedidos,
            long unidadesVendidas,
            double receitaTotal
    ) {
    }

    public record AlertaEstoqueRow(
            Long droneId,
            String droneNome,
            String marcaNome,
            String modeloNome,
            int quantidadeDisponivel,
            double preco
    ) {
    }

    public record VendaEstadoRow(
            String estadoEntrega,
            long quantidadePedidos,
            double receitaTotal
    ) {
    }

    public record PromocaoAtivaRow(
            Long promocaoId,
            String nome,
            BigDecimal percentualDesconto,
            LocalDateTime dataInicio,
            LocalDateTime dataFim,
            long dronesVinculados
    ) {
    }

    public ResumoPedidosRow buscarResumoPedidos(LocalDateTime inicio, LocalDateTime fim) {
        StringBuilder jpql = new StringBuilder("""
                SELECT COUNT(p.id),
                       COALESCE(SUM(CASE WHEN p.statusPedido IN :statusPagos THEN 1L ELSE 0L END), 0L),
                       COALESCE(SUM(CASE WHEN p.statusPedido IN :statusPagos THEN p.valorTotal ELSE 0.0 END), 0.0),
                       COALESCE(SUM(CASE WHEN p.statusPedido = :statusCancelado THEN 1L ELSE 0L END), 0L)
                FROM Pedido p
                """);
        aplicarFiltroDataPedido(jpql, inicio, fim, true);

        TypedQuery<Object[]> query = entityManager.createQuery(jpql.toString(), Object[].class);
        query.setParameter("statusPagos", STATUS_PAGOS);
        query.setParameter("statusCancelado", StatusPedido.CANCELADO);
        vincularParametrosData(query, inicio, fim);

        Object[] row = query.getSingleResult();
        return new ResumoPedidosRow(
                toLong(row[0]),
                toLong(row[1]),
                toDouble(row[2]),
                toLong(row[3])
        );
    }

    public BacklogEnvioRow buscarBacklogEnvio() {
        Object[] row = entityManager.createQuery("""
                SELECT COALESCE(SUM(CASE WHEN p.statusPedido = :pago THEN 1L ELSE 0L END), 0L),
                       COALESCE(SUM(CASE WHEN p.statusPedido = :emSeparacao THEN 1L ELSE 0L END), 0L)
                FROM Pedido p
                """, Object[].class)
                .setParameter("pago", StatusPedido.PAGO)
                .setParameter("emSeparacao", StatusPedido.EM_SEPARACAO)
                .getSingleResult();

        return new BacklogEnvioRow(toLong(row[0]), toLong(row[1]));
    }

    public List<TopDroneRow> buscarTopDrones(LocalDateTime inicio, LocalDateTime fim, int limit) {
        StringBuilder jpql = new StringBuilder("""
                SELECT d.id,
                       d.nome,
                       m.nome,
                       COALESCE(SUM(i.quantidade), 0L),
                       COALESCE(SUM(i.quantidade * i.precoUnitario), 0.0)
                FROM ItemPedido i
                JOIN i.pedido p
                JOIN i.drone d
                JOIN d.marca m
                WHERE p.statusPedido IN :statusPagos
                """);
        aplicarFiltroDataPedido(jpql, inicio, fim, false);
        jpql.append("""
                 GROUP BY d.id, d.nome, m.nome
                 ORDER BY SUM(i.quantidade * i.precoUnitario) DESC, SUM(i.quantidade) DESC, d.id ASC
                """);

        TypedQuery<Object[]> query = entityManager.createQuery(jpql.toString(), Object[].class);
        query.setParameter("statusPagos", STATUS_PAGOS);
        vincularParametrosData(query, inicio, fim);
        query.setMaxResults(limit);

        return query.getResultList().stream()
                .map(row -> new TopDroneRow(
                        (Long) row[0],
                        (String) row[1],
                        (String) row[2],
                        toLong(row[3]),
                        toDouble(row[4])
                ))
                .toList();
    }

    public List<FaturamentoMarcaRow> buscarFaturamentoPorMarca(LocalDateTime inicio, LocalDateTime fim) {
        StringBuilder jpql = new StringBuilder("""
                SELECT m.id,
                       m.nome,
                       COUNT(DISTINCT p.id),
                       COALESCE(SUM(i.quantidade), 0L),
                       COALESCE(SUM(i.quantidade * i.precoUnitario), 0.0)
                FROM ItemPedido i
                JOIN i.pedido p
                JOIN i.drone d
                JOIN d.marca m
                WHERE p.statusPedido IN :statusPagos
                """);
        aplicarFiltroDataPedido(jpql, inicio, fim, false);
        jpql.append("""
                 GROUP BY m.id, m.nome
                 ORDER BY SUM(i.quantidade * i.precoUnitario) DESC, m.nome ASC
                """);

        TypedQuery<Object[]> query = entityManager.createQuery(jpql.toString(), Object[].class);
        query.setParameter("statusPagos", STATUS_PAGOS);
        vincularParametrosData(query, inicio, fim);

        return query.getResultList().stream()
                .map(row -> new FaturamentoMarcaRow(
                        (Long) row[0],
                        (String) row[1],
                        toLong(row[2]),
                        toLong(row[3]),
                        toDouble(row[4])
                ))
                .toList();
    }

    public List<AlertaEstoqueRow> buscarAlertasEstoque(int limiteEstoqueBaixo) {
        return entityManager.createQuery("""
                SELECT d.id,
                       d.nome,
                       m.nome,
                       mo.nome,
                       d.quantidadeDisponivel,
                       d.preco
                FROM Drone d
                JOIN d.marca m
                JOIN d.modelo mo
                WHERE d.ativa = true
                  AND d.quantidadeDisponivel <= :limite
                ORDER BY d.quantidadeDisponivel ASC, d.nome ASC
                """, Object[].class)
                .setParameter("limite", limiteEstoqueBaixo)
                .getResultList()
                .stream()
                .map(row -> new AlertaEstoqueRow(
                        (Long) row[0],
                        (String) row[1],
                        (String) row[2],
                        (String) row[3],
                        toInt(row[4]),
                        toDouble(row[5])
                ))
                .toList();
    }

    public List<VendaEstadoRow> buscarVendasPorEstado(LocalDateTime inicio, LocalDateTime fim) {
        StringBuilder jpql = new StringBuilder("""
                SELECT p.estadoEntrega,
                       COUNT(p.id),
                       COALESCE(SUM(p.valorTotal), 0.0)
                FROM Pedido p
                WHERE p.statusPedido IN :statusPagos
                """);
        aplicarFiltroDataPedido(jpql, inicio, fim, false);
        jpql.append(" GROUP BY p.estadoEntrega ORDER BY SUM(p.valorTotal) DESC");

        TypedQuery<Object[]> query = entityManager.createQuery(jpql.toString(), Object[].class);
        query.setParameter("statusPagos", STATUS_PAGOS);
        vincularParametrosData(query, inicio, fim);

        return query.getResultList().stream()
                .map(row -> new VendaEstadoRow(
                        (String) row[0],
                        toLong(row[1]),
                        toDouble(row[2])
                ))
                .toList();
    }

    public List<PromocaoAtivaRow> buscarPromocoesVigentesEAgendadas(LocalDateTime referencia) {
        return entityManager.createQuery("""
                SELECT pr.id,
                       pr.nome,
                       pr.percentualDesconto,
                       pr.dataInicio,
                       pr.dataFim,
                       COUNT(d.id)
                FROM Promocao pr
                LEFT JOIN pr.drones d
                WHERE pr.dataFim >= :referencia
                GROUP BY pr.id, pr.nome, pr.percentualDesconto, pr.dataInicio, pr.dataFim
                ORDER BY pr.dataInicio ASC, pr.id ASC
                """, Object[].class)
                .setParameter("referencia", referencia)
                .getResultList()
                .stream()
                .map(row -> new PromocaoAtivaRow(
                        (Long) row[0],
                        (String) row[1],
                        (BigDecimal) row[2],
                        (LocalDateTime) row[3],
                        (LocalDateTime) row[4],
                        toLong(row[5])
                ))
                .toList();
    }

    private void aplicarFiltroDataPedido(
            StringBuilder jpql,
            LocalDateTime inicio,
            LocalDateTime fim,
            boolean iniciarComWhere) {
        if (inicio != null && fim != null) {
            jpql.append(iniciarComWhere ? " WHERE " : " AND ");
            jpql.append("p.dataPedido >= :inicio AND p.dataPedido <= :fim");
        }
    }

    private void vincularParametrosData(TypedQuery<?> query, LocalDateTime inicio, LocalDateTime fim) {
        if (inicio != null && fim != null) {
            query.setParameter("inicio", inicio);
            query.setParameter("fim", fim);
        }
    }

    private long toLong(Object valor) {
        return valor == null ? 0L : ((Number) valor).longValue();
    }

    private int toInt(Object valor) {
        return valor == null ? 0 : ((Number) valor).intValue();
    }

    private double toDouble(Object valor) {
        return valor == null ? 0.0 : ((Number) valor).doubleValue();
    }
}
