import { HttpErrorResponse } from '@angular/common/http';
import { StatusPagamento, StatusPedido } from '../../core/models/checkout/Checkout';

export function extrairMensagemErroApi(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    const mensagem = error.error?.detail ?? error.error?.error?.message ?? error.error?.message;
    if (typeof mensagem === 'string' && mensagem.trim()) {
      return mensagem;
    }
    if (error.status === 401) {
      return 'Sua sessão expirou. Entre novamente para continuar.';
    }
    if (error.status === 403) {
      return 'Você não tem permissão para realizar esta ação.';
    }
  }
  return fallback;
}

export function urlExternaSegura(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  const limpa = url.trim();
  if (/^https?:\/\//i.test(limpa)) {
    return limpa;
  }
  return null;
}

export function rotuloStatusPedido(status: StatusPedido | string): string {
  switch (status) {
    case 'PENDENTE':
      return 'Aguardando pagamento';
    case 'PAGO':
      return 'Pago';
    case 'EM_SEPARACAO':
      return 'Em separação';
    case 'ENVIADO':
      return 'Enviado';
    case 'ENTREGUE':
      return 'Entregue';
    case 'CANCELADO':
      return 'Cancelado';
    default:
      return status;
  }
}

export function rotuloStatusPagamento(status: StatusPagamento | string): string {
  switch (status) {
    case 'PROCESSANDO':
      return 'Gerando cobrança';
    case 'PENDENTE':
      return 'Aguardando pagamento';
    case 'APROVADO':
      return 'Aprovado';
    case 'RECUSADO':
      return 'Recusado';
    case 'EXPIRADO':
      return 'Expirado';
    case 'CANCELADO':
      return 'Cancelado';
    case 'ESTORNADO':
      return 'Estornado';
    default:
      return status;
  }
}

export function classeBadgeStatusPedido(status: StatusPedido | string): string {
  switch (status) {
    case 'PAGO':
    case 'ENTREGUE':
      return 'bg-mist-green text-leaf';
    case 'EM_SEPARACAO':
    case 'ENVIADO':
      return 'bg-mist text-ink';
    case 'PENDENTE':
      return 'bg-amber-soft text-amber-ink';
    case 'CANCELADO':
      return 'bg-danger-soft text-danger';
    default:
      return 'bg-mist text-subtle';
  }
}

export function classeBadgeStatusPagamento(status: StatusPagamento | string): string {
  switch (status) {
    case 'APROVADO':
      return 'bg-mist-green text-leaf';
    case 'PROCESSANDO':
    case 'PENDENTE':
      return 'bg-amber-soft text-amber-ink';
    case 'RECUSADO':
    case 'EXPIRADO':
    case 'CANCELADO':
    case 'ESTORNADO':
      return 'bg-danger-soft text-danger';
    default:
      return 'bg-mist text-subtle';
  }
}
