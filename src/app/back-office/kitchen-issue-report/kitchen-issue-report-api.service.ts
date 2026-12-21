import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult } from '../shared/back-office.models';
import { StockReportLookups } from '../shared/report.models';
import { SalesReportPage, SalesReportPaging } from '../shared/sales-report-api.service';

export interface KitchenIssueReportFilter {
  FromDate: string;
  ToDate: string;
  KitchenId: number;
  GroupId: number;
  RawMaterialId: number;
  ChallanNo: string;
}

@Injectable({ providedIn: 'root' })
export class KitchenIssueReportApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${AppConfig.apiUrl}StockReports/`;

  getLookups(): Observable<StockReportLookups> {
    return this.http.get<StockReportLookups>(`${this.apiUrl}Lookups`);
  }

  getChallans(filter: Pick<KitchenIssueReportFilter, 'FromDate' | 'ToDate' | 'KitchenId'>): Observable<BackOfficeResult<string[]>> {
    return this.http.get<BackOfficeResult<string[]>>(`${this.apiUrl}KitchenIssueChallans`, {
      params: new HttpParams({ fromObject: { ...filter } }),
    });
  }

  getReport(
    filter: KitchenIssueReportFilter,
    paging: SalesReportPaging,
  ): Observable<BackOfficeResult<SalesReportPage>> {
    return this.http.get<BackOfficeResult<SalesReportPage>>(`${this.apiUrl}KitchenIssue`, {
      params: new HttpParams({ fromObject: { ...filter, ...paging } }),
    });
  }
}
