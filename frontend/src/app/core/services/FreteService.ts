import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CalculoFreteRequest, CalculoFreteResponse } from '../models/frete/Frete';

@Injectable({ providedIn: 'root' })
export class FreteService {
  private readonly http = inject(HttpClient, { optional: true });
  private readonly apiUrl = `${environment.apiUrl}/frete`;
  readonly disponivel = this.http !== null;

  calcular(payload: CalculoFreteRequest): Observable<CalculoFreteResponse> {
    if (!this.http) {
      return EMPTY;
    }
    return this.http.post<CalculoFreteResponse>(`${this.apiUrl}/calcular`, payload);
  }
}
