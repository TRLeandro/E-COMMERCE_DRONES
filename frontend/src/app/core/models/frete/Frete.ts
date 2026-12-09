export type ModalidadeFrete = 'ECONOMICO' | 'EXPRESSO';

export interface ItemFreteRequest {
  droneId: number;
  quantidade: number;
}

export interface CalculoFreteRequest {
  cepDestino: string;
  itens: ItemFreteRequest[];
}

export interface OpcaoFrete {
  modalidade: ModalidadeFrete;
  nome: string;
  valor: number;
  valorOriginal: number;
  gratis: boolean;
  prazoDiasUteis: number;
  descricao: string;
}

export interface CalculoFreteResponse {
  cepDestino: string;
  ufDestino: string;
  regiaoDestino: string;
  pesoTotalGramas: number;
  subtotalItens: number;
  valorMinimoFreteGratis: number;
  opcoes: OpcaoFrete[];
}
