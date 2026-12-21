import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult } from './back-office.models';
import {
  AccountsSetupResponse,
  AccountsSystem,
  AreaSetup,
  AreasResponse,
  CommentsResponse,
  DiningTable,
  DiningTablesResponse,
  SaveAccountsRequest,
  SaveAreaRequest,
  SaveDiningTableRequest,
  SaveServiceChargeRequest,
  ServiceChargeSetup,
  ServiceChargesResponse,
  VoidReasonsResponse,
} from './global-setup.models';

/** Calls the Global Setup API (Area, Table, Comments, Service Charge, Void Reason, QB Accounts). */
@Injectable({ providedIn: 'root' })
export class GlobalSetupApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = AppConfig.apiUrl;

  // ---------- Area Setup ----------

  getAreas(): Observable<AreasResponse> {
    return this.http.get<AreasResponse>(`${this.apiUrl}AreaSetup/Areas`);
  }

  saveArea(request: SaveAreaRequest): Observable<BackOfficeResult<AreaSetup>> {
    return this.http.post<BackOfficeResult<AreaSetup>>(`${this.apiUrl}AreaSetup/Save`, request);
  }

  deleteArea(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}AreaSetup/Delete`, { Id: id });
  }

  // ---------- Table Setup ----------

  getTables(): Observable<DiningTablesResponse> {
    return this.http.get<DiningTablesResponse>(`${this.apiUrl}TableSetup/Tables`);
  }

  saveTable(request: SaveDiningTableRequest): Observable<BackOfficeResult<DiningTable>> {
    return this.http.post<BackOfficeResult<DiningTable>>(`${this.apiUrl}TableSetup/Save`, request);
  }

  deleteTable(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}TableSetup/Delete`, { Id: id });
  }

  // ---------- Comments Setup ----------

  getComments(): Observable<CommentsResponse> {
    return this.http.get<CommentsResponse>(`${this.apiUrl}CommentsSetup/Comments`);
  }

  saveComment(id: number | null, text: string): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}CommentsSetup/Save`, { Id: id, Instruction: text });
  }

  deleteComment(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}CommentsSetup/Delete`, { Id: id });
  }

  // ---------- Service Charge ----------

  getServiceCharges(): Observable<ServiceChargesResponse> {
    return this.http.get<ServiceChargesResponse>(`${this.apiUrl}ServiceChargeSetup/Charges`);
  }

  saveServiceCharge(request: SaveServiceChargeRequest): Observable<BackOfficeResult<ServiceChargeSetup>> {
    return this.http.post<BackOfficeResult<ServiceChargeSetup>>(`${this.apiUrl}ServiceChargeSetup/Save`, request);
  }

  deleteServiceCharge(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}ServiceChargeSetup/Delete`, { Id: id });
  }

  // ---------- Void Reason ----------

  getVoidReasons(): Observable<VoidReasonsResponse> {
    return this.http.get<VoidReasonsResponse>(`${this.apiUrl}VoidReasonSetup/Reasons`);
  }

  saveVoidReason(id: number | null, text: string): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}VoidReasonSetup/Save`, { Id: id, Reason: text });
  }

  deleteVoidReason(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}VoidReasonSetup/Delete`, { Id: id });
  }

  // ---------- QB Accounts Setup ----------

  getAccounts(system: AccountsSystem): Observable<AccountsSetupResponse> {
    return this.http.get<AccountsSetupResponse>(`${this.apiUrl}QbAccountsSetup/Accounts`, { params: { system } });
  }

  saveAccounts(request: SaveAccountsRequest): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}QbAccountsSetup/Save`, request);
  }
}
