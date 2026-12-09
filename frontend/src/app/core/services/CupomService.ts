import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CupomRequest,
  CupomResponse,
  ValidarCupomRequest,
  ValidarCupomResponse,
} from '../models/cupom/Cupom';
import { PagedResponse } from '../models/PagedResponse';

@Injectable({ providedIn: 'root' })
export class CupomService {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly apiUrl = `${environment.apiUrl}/cupons`;
  readonly disponivel = this.http !== null;

  findAll(page = 0, pageSize = 10, termo = ''): Observable<PagedResponse<CupomResponse>> {
    if (!this.http) {
      return EMPTY;
    }
    let params = new HttpParams()
      .set('page', page.toString())
      .set('pageSize', pageSize.toString());
    if (termo.trim()) {
      params = params.set('termo', termo.trim());
    }
    return this.http.get<PagedResponse<CupomResponse>>(`${this.apiUrl}/admin`, { params });
  }

  findById(id: number): Observable<CupomResponse> {
    if (!this.http) {
      return EMPTY;
    }
    return this.http.get<CupomResponse>(`${this.apiUrl}/admin/${id}`);
  }

  save(cupom: CupomRequest): Observable<CupomResponse> {
    if (!this.http) {
      return EMPTY;
    }
    return this.http.post<CupomResponse>(`${this.apiUrl}/admin`, cupom);
  }

  update(id: number, cupom: CupomRequest): Observable<CupomResponse> {
    if (!this.http) {
      return EMPTY;
    }
    return this.http.put<CupomResponse>(`${this.apiUrl}/admin/${id}`, cupom);
  }

  alternarAtivo(id: number, ativo: boolean): Observable<CupomResponse> {
    if (!this.http) {
      return EMPTY;
    }
    return this.http.patch<CupomResponse>(`${this.apiUrl}/admin/${id}/ativo`, { ativo });
  }

  delete(id: number): Observable<void> {
    if (!this.http) {
      return EMPTY;
    }
    return this.http.delete<void>(`${this.apiUrl}/admin/${id}`);
  }

  validar(payload: ValidarCupomRequest): Observable<ValidarCupomResponse> {
    if (!this.http) {
      return EMPTY;
    }
    return this.http.post<ValidarCupomResponse>(`${this.apiUrl}/validar`, payload);
  }
}
