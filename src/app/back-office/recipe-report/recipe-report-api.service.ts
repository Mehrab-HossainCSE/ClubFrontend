import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult, RecipeSetupResponse } from '../shared/back-office.models';
import { SalesReportPage } from '../shared/sales-report-api.service';

export interface RecipeReportPaging {
  Page: number;
  PageSize: number;
  AllPages?: boolean;
  Refresh?: boolean;
}

export interface RecipeReportFilter {
  CategoryId: string;
  ItemId: string;
}

@Injectable({ providedIn: 'root' })
export class RecipeReportApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${AppConfig.apiUrl}RecipeReports/`;

  getLookups(): Observable<RecipeSetupResponse> {
    return this.http.get<RecipeSetupResponse>(`${this.apiUrl}Lookups`);
  }

  getReport(
    filter: RecipeReportFilter,
    paging: RecipeReportPaging,
  ): Observable<BackOfficeResult<SalesReportPage>> {
    return this.http.get<BackOfficeResult<SalesReportPage>>(`${this.apiUrl}Recipe`, {
      params: new HttpParams({ fromObject: { ...filter, ...paging } }),
    });
  }
}
