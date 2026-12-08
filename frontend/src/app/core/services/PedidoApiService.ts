import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { PagedResponse } from '../models/PagedResponse';
import {
  MetodoPagamentoCheckout,
  PagamentoResumo,
  PedidoDetalhe,
  StatusLogisticoAdmin,
  StatusPedido,
} from '../models/checkout/Checkout';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class PedidoApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/pedidos`;

  listarMeusPedidos(page = 0, pageSize = 10): Observable<PagedResponse<PedidoDetalhe>> {
    const params = new HttpParams()
      .set('page', page)
      .set('pageSize', pageSize);
    return this.http.get<PagedResponse<PedidoDetalhe>>(this.apiUrl, { params });
  }

  obterMeuPedido(id: number): Observable<PedidoDetalhe> {
    return this.http.get<PedidoDetalhe>(`${this.apiUrl}/${id}`);
  }

  obterPagamentoAtual(pedidoId: number): Observable<PagamentoResumo> {
    return this.http.get<PagamentoResumo>(`${this.apiUrl}/${pedidoId}/pagamento-atual`);
  }

  retentarPagamento(pedidoId: number, metodoPagamento: MetodoPagamentoCheckout): Observable<PagamentoResumo> {
    return this.http.post<PagamentoResumo>(
      `${this.apiUrl}/${pedidoId}/pagamentos/retentar`,
      { metodoPagamento },
    );
  }

  sincronizarPagamento(pedidoId: number): Observable<PedidoDetalhe> {
    return this.http.post<PedidoDetalhe>(`${this.apiUrl}/${pedidoId}/pagamentos/sincronizar`, {});
  }

  cancelarPedido(pedidoId: number): Observable<PedidoDetalhe> {
    return this.http.patch<PedidoDetalhe>(`${this.apiUrl}/${pedidoId}/cancelar`, {});
  }

  listarTodosAdmin(
    page = 0,
    pageSize = 10,
    status?: StatusPedido | null,
  ): Observable<PagedResponse<PedidoDetalhe>> {
    let params = new HttpParams()
      .set('page', page)
      .set('pageSize', pageSize);
    if (status) {
      params = params.set('status', status);
    }
    return this.http.get<PagedResponse<PedidoDetalhe>>(`${this.apiUrl}/admin`, { params });
  }

  atualizarStatusAdmin(
    pedidoId: number,
    statusPedido: StatusLogisticoAdmin,
    codigoRastreio?: string | null,
  ): Observable<PedidoDetalhe> {
    return this.http.patch<PedidoDetalhe>(`${this.apiUrl}/admin/${pedidoId}/status`, {
      statusPedido,
      codigoRastreio: codigoRastreio?.trim() || null,
    });
  }
}
