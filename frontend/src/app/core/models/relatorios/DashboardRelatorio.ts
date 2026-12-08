export type PeriodoRelatorioCodigo = '7D' | '30D' | '90D' | '12M' | 'ALL' | 'CUSTOM';

export type TipoRelatorioCsvSlug =
  | 'top-drones'
  | 'faturamento-marcas'
  | 'estoque-baixo'
  | 'vendas-estados'
  | 'promocoes';

export type NivelAlertaEstoque = 'ESGOTADO' | 'CRITICO' | 'BAIXO';
export type SituacaoPromocaoRelatorio = 'VIGENTE' | 'AGENDADA';

export interface RelatorioDashboardParams {
  periodo?: PeriodoRelatorioCodigo;
  dataInicio?: string | null;
  dataFim?: string | null;
  limiteEstoqueBaixo?: number;
  topLimit?: number;
}

export interface FiltroRelatorio {
  periodo: PeriodoRelatorioCodigo;
  periodoRotulo: string;
  dataInicio: string | null;
  dataFim: string | null;
  periodoAnteriorInicio: string | null;
  periodoAnteriorFim: string | null;
  limiteEstoqueBaixo: number;
  topLimit: number;
  geradoEm: string;
}

export interface KpiMetric {
  valorAtual: number;
  valorAnterior: number | null;
  variacaoPercentual: number | null;
}

export interface KpisExecutivos {
  faturamentoAprovado: KpiMetric;
  pedidosPagos: KpiMetric;
  ticketMedio: KpiMetric;
  taxaCancelamento: KpiMetric;
  totalPedidosPeriodo: number;
  pedidosCanceladosPeriodo: number;
  pedidosAguardandoEnvio: number;
  pedidosPagosAguardandoSeparacao: number;
  pedidosEmSeparacao: number;
}

export interface TopDroneRelatorio {
  droneId: number;
  droneNome: string;
  marcaNome: string;
  unidadesVendidas: number;
  receitaTotal: number;
  participacaoReceitaPercentual: number;
}

export interface FaturamentoMarcaRelatorio {
  marcaId: number;
  marcaNome: string;
  quantidadePedidos: number;
  unidadesVendidas: number;
  receitaTotal: number;
  participacaoPercentual: number;
}

export interface AlertaEstoqueDrone {
  droneId: number;
  droneNome: string;
  marcaNome: string;
  modeloNome: string;
  quantidadeDisponivel: number;
  preco: number;
  nivelAlerta: NivelAlertaEstoque;
}

export interface VendaEstadoRelatorio {
  estado: string;
  quantidadePedidos: number;
  receitaTotal: number;
  ticketMedio: number;
  participacaoPercentual: number;
}

export interface PromocaoRelatorio {
  promocaoId: number;
  nome: string;
  percentualDesconto: number;
  dataInicio: string;
  dataFim: string;
  situacao: SituacaoPromocaoRelatorio;
  dronesVinculados: number;
}

export interface DashboardRelatorioResponse {
  filtro: FiltroRelatorio;
  kpis: KpisExecutivos;
  topDrones: TopDroneRelatorio[];
  faturamentoPorMarca: FaturamentoMarcaRelatorio[];
  alertasEstoque: AlertaEstoqueDrone[];
  vendasPorEstado: VendaEstadoRelatorio[];
  promocoes: PromocaoRelatorio[];
}
