import { HttpClient } from "@angular/common/http";
import { Injectable } from "@angular/core";
import { Observable } from "rxjs";
import { PagedResponse } from "../models/PagedResponse";
import { Camera } from "../models/camera/Camera";
import { environment } from "../../../environments/environment";

@Injectable({providedIn: 'root'})
export class CameraService {
    private readonly apiUrl = `${environment.apiUrl}/cameras/admin`;
    private readonly apiUrlEcommerce = `${environment.apiUrl}/cameras`;

    constructor(private http: HttpClient) { }
    
    findAll(page: number = 0, pageSize: number = 10): Observable<PagedResponse<Camera>> {
        return this.http.get<PagedResponse<Camera>>(`${this.apiUrl}?page=${page}&pageSize=${pageSize}`);
    }

    findByModelo(page: number = 0, pageSize: number = 10, modelo: string): Observable<PagedResponse<Camera>> {
        return this.http.get<PagedResponse<Camera>>(
            `${this.apiUrlEcommerce}/modelos/${encodeURIComponent(modelo)}?page=${page}&pageSize=${pageSize}`
        );
    }
    
    findById(id: any): Observable<Camera> {
        return this.http.get<Camera>(`${this.apiUrl}/${id}`);
    }
    
    create(camera: Camera): Observable<Camera> {
        return this.http.post<Camera>(this.apiUrl, camera);
    }
    
    update(id: any, camera: Camera): Observable<Camera> {
        return this.http.put<Camera>(`${this.apiUrl}/${id}`, camera);
    }

    delete(id: any): Observable<void> {
        return this.http.delete<void>(`${this.apiUrl}/${id}`);
    }
}