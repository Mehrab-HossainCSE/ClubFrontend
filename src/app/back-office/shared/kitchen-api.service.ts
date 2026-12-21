import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult } from './back-office.models';
import { ItemHold, KitchenDisplayData, KitchenVoidLines } from './kitchen.models';

/** Calls the Kitchen API (Kitchen Display, Item Order Hold). Read failures with apiErrorMessage(). */
@Injectable({ providedIn: 'root' })
export class KitchenApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = AppConfig.apiUrl;

  // ---------- Kitchen Display ----------

  getOrders(kitchenId: number | null): Observable<BackOfficeResult<KitchenDisplayData>> {
    return this.http.get<BackOfficeResult<KitchenDisplayData>>(`${this.apiUrl}KitchenDisplay/Orders`, { params: this.kitchen(kitchenId) });
  }

  advance(kot: string, fromStatus: string, kitchenId: number | null): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}KitchenDisplay/Advance`, { Kot: kot, FromStatus: fromStatus, KitchenId: kitchenId });
  }

  getVoidLines(kot: string, kitchenId: number | null): Observable<BackOfficeResult<KitchenVoidLines>> {
    return this.http.get<BackOfficeResult<KitchenVoidLines>>(`${this.apiUrl}KitchenDisplay/VoidLines`, {
      params: this.kitchen(kitchenId).set('kot', kot),
    });
  }

  void(request: { Kot: string; KitchenId: number | null; IsReject: boolean; Lines: { ItemId: string; ItemSl: number }[] }): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}KitchenDisplay/Void`, request);
  }

  // ---------- Item Order Hold ----------

  getHoldItems(): Observable<ItemHold[]> {
    return this.http.get<ItemHold[]>(`${this.apiUrl}ItemOrderHold/Items`);
  }

  saveHold(changes: { ItemId: string; IsActive: boolean }[]): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}ItemOrderHold/Save`, { Changes: changes });
  }

  private kitchen(kitchenId: number | null): HttpParams {
    return kitchenId ? new HttpParams().set('kitchenId', kitchenId) : new HttpParams();
  }
}
