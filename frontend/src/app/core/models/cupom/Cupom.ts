import { ModalidadeFrete } from '../frete/Frete';

export type TipoDescontoCupom = 'PERCENTUAL' | 'VALOR_FIXO' | 'FRETE_GRATIS';

export type SituacaoCupom = 'VIGENTE' | 'AGENDADO' | 'ENCERRADO' | 'ESGOTADO' | 'INATIVO';

export interface CupomRequest {
  codigo: string;
  descricao?: string | null;
  tipoDesconto: TipoDescontoCupom;
  valorDesconto: number;
  valorMinimoPedido?: number | null;
  descontoMaximo?: number | null;
  dataInicio: string;
  dataFim: string;
  limiteUsosTotal?: number | null;
  limiteUsosPorCliente?: number | null;
  ativo: boolean;
}

export interface CupomResponse {
  id: number;
  codigo: string;
  descricao: string | null;
  tipoDesconto: TipoDescontoCupom;
  valorDesconto: number;
  valorMinimoPedido: number | null;
  descontoMaximo: number | null;
  dataInicio: string;
  dataFim: string;
  limiteUsosTotal: number | null;
  usosAtuais: number;
  limiteUsosPorCliente: number | null;
  ativo: boolean;
  situacao: SituacaoCupom;
}

export interface ValidarCupomRequest {
  codigo: string;
  itens: { droneId: number; quantidade: number }[];
  enderecoId?: number | null;
  cepDestino?: string | null;
  modalidadeFrete?: ModalidadeFrete;
}

export interface ValidarCupomResponse {
  valido: boolean;
  codigo: string;
  tipoDesconto: TipoDescontoCupom;
  valorDescontoConfigurado: number;
  subtotalItens: number;
  valorFreteOriginal: number;
  valorFreteFinal: number;
  valorDesconto: number;
  valorTotal: number;
  modalidadeFrete: ModalidadeFrete;
  prazoEntregaDias: number | null;
  mensagem: string;
}
