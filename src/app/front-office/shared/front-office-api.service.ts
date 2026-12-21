import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import {
  ApiResponse,
  AreaSelectionResponse,
  ChairDto,
  MemberDto,
  MenuResponse,
  OrderRequest,
  ReprintSearchItem,
  ReprintType,
  SubmitOrderRequest,
  SubmitOrderResponse,
  TableDto,
  ValidateOrderResponse,
  VoidInvoiceResponse,
  VoidRequest,
  VoidResponse,
} from './front-office.models';

/** Calls api/FrontOffice/*. Failures arrive as HttpErrorResponse; read them with apiErrorMessage(). */
@Injectable({ providedIn: 'root' })
export class FrontOfficeApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${AppConfig.apiUrl}FrontOffice/`;

  /** Object URLs of images already fetched; images need the bearer token, so <img src> cannot load them directly. */
  private readonly imageCache = new Map<string, Observable<string | null>>();

  getAreaSelection(): Observable<AreaSelectionResponse> {
    return this.http.get<AreaSelectionResponse>(`${this.baseUrl}AreaSelection`);
  }

  getTables(areaId: number): Observable<TableDto[]> {
    return this.http.get<TableDto[]>(`${this.baseUrl}Tables`, { params: { areaId } });
  }

  getChairs(tableId: number): Observable<ChairDto[]> {
    return this.http.get<ChairDto[]>(`${this.baseUrl}Chairs`, { params: { tableId } });
  }

  releaseChair(chairId: number): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(`${this.baseUrl}ReleaseChair`, { ChairId: chairId });
  }

  findMembers(card: string): Observable<MemberDto[]> {
    return this.http.get<MemberDto[]>(`${this.baseUrl}Members`, { params: { card } });
  }

  getMenu(serviceChargeId: number): Observable<MenuResponse> {
    return this.http
      .get<ApiResponse<MenuResponse>>(`${this.baseUrl}Menu`, { params: { serviceChargeId } })
      .pipe(map((r) => r.Data!));
  }

  validateOrder(order: OrderRequest): Observable<ValidateOrderResponse> {
    return this.http.post<ApiResponse<ValidateOrderResponse>>(`${this.baseUrl}ValidateOrder`, order).pipe(map((r) => r.Data!));
  }

  markAttendance(prvCusId: string): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(`${this.baseUrl}MarkAttendance`, { PrvCusID: prvCusId });
  }

  submitOrder(order: SubmitOrderRequest): Observable<SubmitOrderResponse> {
    return this.http.post<ApiResponse<SubmitOrderResponse>>(`${this.baseUrl}SubmitOrder`, order).pipe(map((r) => r.Data!));
  }

  getVoidInvoice(invoice: string): Observable<VoidInvoiceResponse> {
    return this.http
      .get<ApiResponse<VoidInvoiceResponse>>(`${this.baseUrl}VoidInvoice`, { params: { invoice } })
      .pipe(map((r) => r.Data!));
  }

  voidInvoice(request: VoidRequest): Observable<ApiResponse<VoidResponse>> {
    return this.http.post<ApiResponse<VoidResponse>>(`${this.baseUrl}Void`, request);
  }

  printVoid(invoice: string): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(`${this.baseUrl}PrintVoid`, { Invoice: invoice });
  }

  searchReprint(from: string, to: string, card: string): Observable<ReprintSearchItem[]> {
    let params = new HttpParams().set('from', from).set('to', to);
    if (card.trim()) {
      params = params.set('card', card.trim());
    }
    return this.http
      .get<ApiResponse<ReprintSearchItem[]>>(`${this.baseUrl}ReprintInvoices`, { params })
      .pipe(map((r) => r.Data ?? []));
  }

  reprint(invoice: string, type: ReprintType): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(`${this.baseUrl}Reprint`, { Invoice: invoice, Type: type });
  }

  itemImage(itemId: string): Observable<string | null> {
    return this.image(`ItemImage?itemId=${encodeURIComponent(itemId)}`);
  }

  categoryImage(categoryId: string): Observable<string | null> {
    return this.image(`CategoryImage?categoryId=${encodeURIComponent(categoryId)}`);
  }

  /** The member photo is not cached: it can change between visits. */
  memberPhoto(prvCusId: string): Observable<string | null> {
    return this.http
      .get(`${this.baseUrl}MemberPhoto`, { params: { prvCusId }, responseType: 'blob' })
      .pipe(
        map((blob) => URL.createObjectURL(blob)),
        catchError(() => of(null))
      );
  }

  /** null when the image is missing or cannot be loaded; the caller then shows initials. */
  private image(path: string): Observable<string | null> {
    let cached = this.imageCache.get(path);
    if (!cached) {
      cached = this.http.get(`${this.baseUrl}${path}`, { responseType: 'blob' }).pipe(
        map((blob) => URL.createObjectURL(blob)),
        catchError(() => of(null)),
        shareReplay(1)
      );
      this.imageCache.set(path, cached);
    }
    return cached;
  }
}
