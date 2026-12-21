import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult } from './back-office.models';
import {
  ItemExcelReadResponse,
  ItemExcelSheetKey,
  ItemExcelUploadResult,
  ItemOptionGroupsResponse,
  ItemsOptionsSetupResponse,
  NonSalebleItem,
  NonSalebleItemsResponse,
  SaveItemOptionGroupRequest,
  SaveNonSalebleItemRequest,
} from './item-setup.models';

/** Calls the Item Setup API (Items Options, Excel upload, Non Saleble Item). */
@Injectable({ providedIn: 'root' })
export class ItemSetupApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = AppConfig.apiUrl;

  // ---------- Items Options ----------

  getItemsOptionsSetup(): Observable<ItemsOptionsSetupResponse> {
    return this.http.get<ItemsOptionsSetupResponse>(`${this.apiUrl}ItemsOptions/Setup`);
  }

  getItemOptionGroups(itemId: string): Observable<BackOfficeResult<ItemOptionGroupsResponse>> {
    return this.http.get<BackOfficeResult<ItemOptionGroupsResponse>>(`${this.apiUrl}ItemsOptions/Groups`, { params: { itemId } });
  }

  saveItemOptionGroup(request: SaveItemOptionGroupRequest): Observable<BackOfficeResult<ItemOptionGroupsResponse>> {
    return this.http.post<BackOfficeResult<ItemOptionGroupsResponse>>(`${this.apiUrl}ItemsOptions/Save`, request);
  }

  deleteItemOptionGroup(itemId: string, groupName: string): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}ItemsOptions/Delete`, { ItemId: itemId, GroupName: groupName });
  }

  // ---------- Excel upload ----------

  downloadItemExcelTemplate(): Observable<Blob> {
    return this.http.get(`${this.apiUrl}ItemExcelUpload/Template`, { responseType: 'blob' });
  }

  readItemExcel(file: File): Observable<BackOfficeResult<ItemExcelReadResponse>> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.post<BackOfficeResult<ItemExcelReadResponse>>(`${this.apiUrl}ItemExcelUpload/Read`, body);
  }

  uploadItemExcelSheet(file: File, sheet: ItemExcelSheetKey): Observable<BackOfficeResult<ItemExcelUploadResult>> {
    const body = new FormData();
    body.append('file', file, file.name);
    body.append('sheet', sheet);
    return this.http.post<BackOfficeResult<ItemExcelUploadResult>>(`${this.apiUrl}ItemExcelUpload/Upload`, body);
  }

  // ---------- Non Saleble Item ----------

  getNonSalebleItems(): Observable<NonSalebleItemsResponse> {
    return this.http.get<NonSalebleItemsResponse>(`${this.apiUrl}NonSalebleItem/Items`);
  }

  saveNonSalebleItem(request: SaveNonSalebleItemRequest): Observable<BackOfficeResult<NonSalebleItem>> {
    return this.http.post<BackOfficeResult<NonSalebleItem>>(`${this.apiUrl}NonSalebleItem/Save`, request);
  }

  deleteNonSalebleItem(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}NonSalebleItem/Delete`, { Id: id });
  }
}
