import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  DashboardRelatorioResponse,
  RelatorioDashboardParams,
  TipoRelatorioCsvSlug,
} from '../models/relatorios/DashboardRelatorio';

@Injectable({ providedIn: 'root' })
export class RelatorioAdminService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/admin/relatorios`;

  obterDashboard(filtros: RelatorioDashboardParams = {}): Observable<DashboardRelatorioResponse> {
    return this.http.get<DashboardRelatorioResponse>(`${this.apiUrl}/dashboard`, {
      params: this.montarParams(filtros),
    });
  }

  exportarPdf(filtros: RelatorioDashboardParams = {}): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.apiUrl}/export/pdf`, {
      params: this.montarParams(filtros),
      observe: 'response',
      responseType: 'blob',
    });
  }

  exportarCsv(
    tipo: TipoRelatorioCsvSlug,
    filtros: RelatorioDashboardParams = {},
  ): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.apiUrl}/export/csv/${tipo}`, {
      params: this.montarParams(filtros),
      observe: 'response',
      responseType: 'blob',
    });
  }

  extrairNomeArquivo(resposta: HttpResponse<Blob>, fallback: string): string {
    const disposition = resposta.headers.get('Content-Disposition') ?? '';
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    return match?.[1]?.trim() || fallback;
  }

  private montarParams(filtros: RelatorioDashboardParams): HttpParams {
    let params = new HttpParams();
    if (filtros.periodo) {
      params = params.set('periodo', filtros.periodo);
    }
    if (filtros.dataInicio) {
      params = params.set('dataInicio', filtros.dataInicio);
    }
    if (filtros.dataFim) {
      params = params.set('dataFim', filtros.dataFim);
    }
    if (filtros.limiteEstoqueBaixo !== undefined && filtros.limiteEstoqueBaixo !== null) {
      params = params.set('limiteEstoqueBaixo', String(filtros.limiteEstoqueBaixo));
    }
    if (filtros.topLimit !== undefined && filtros.topLimit !== null) {
      params = params.set('topLimit', String(filtros.topLimit));
    }
    return params;
  }
}
