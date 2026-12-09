import { ModalidadeFrete } from '../frete/Frete';

export type MetodoPagamentoCheckout = 'PIX' | 'CARTAO';

export type StatusPedido =
  | 'PENDENTE'
  | 'PAGO'
  | 'EM_SEPARACAO'
  | 'ENVIADO'
  | 'ENTREGUE'
  | 'CANCELADO';

export type StatusPagamento =
  | 'PROCESSANDO'
  | 'PENDENTE'
  | 'APROVADO'
  | 'RECUSADO'
  | 'EXPIRADO'
  | 'CANCELADO'
  | 'ESTORNADO';

export type StatusLogisticoAdmin = 'EM_SEPARACAO' | 'ENVIADO' | 'ENTREGUE';

export interface CheckoutRequest {
  enderecoId: number;
  itens: { droneId: number; quantidade: number }[];
  metodoPagamento: MetodoPagamentoCheckout;
  modalidadeFrete?: ModalidadeFrete;
  codigoCupom?: string | null;
}

export interface ItemPedidoDetalhe {
  id: number;
  droneId: number | null;
  droneNome?: string | null;
  quantidade: number;
  precoUnitario: number;
  subtotal: number;
}

export interface PagamentoResumo {
  id: number;
  metodo: MetodoPagamentoCheckout | string;
  valor: number;
  statusPagamento: StatusPagamento;
  invoiceUrl: string | null;
  pixQrCodeBase64: string | null;
  pixCopiaECola: string | null;
  pixExpiracao: string | null;
  motivoRecusa: string | null;
  criadoEm: string | null;
  pagoEm: string | null;
}

export interface CheckoutPedido {
  id: number;
  subtotalItens?: number;
  valorDesconto?: number;
  cupomCodigo?: string | null;
  modalidadeFrete?: ModalidadeFrete | null;
  valorFrete?: number;
  prazoEntregaDias?: number | null;
  valorTotal: number;
  statusPedido: StatusPedido | string;
}

export interface PedidoDetalhe {
  id: number;
  dataPedido: string;
  subtotalItens?: number;
  valorDesconto?: number;
  cupomCodigo?: string | null;
  modalidadeFrete?: ModalidadeFrete | null;
  valorFrete?: number;
  prazoEntregaDias?: number | null;
  valorTotal: number;
  statusPedido: StatusPedido;
  usuarioId: number | null;
  itens: ItemPedidoDetalhe[];
  rua: string;
  bairro: string;
  cidade: string;
  estado: string;
  cep: string;
  expiraEm: string | null;
  codigoRastreio: string | null;
  enviadoEm: string | null;
  entregueEm: string | null;
  ultimoPagamento: PagamentoResumo | null;
  pagamentos: PagamentoResumo[];
}

export interface CheckoutResponse {
  pedido: CheckoutPedido;
  metodoPagamento: MetodoPagamentoCheckout;
  pagamentoId: number;
  statusPagamento: StatusPagamento | string;
  codigoPixDemonstracao: string | null;
  invoiceUrl?: string | null;
  pixQrCodeBase64?: string | null;
  pixCopiaECola?: string | null;
  expiraEm?: string | null;
}
