import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult } from './back-office.models';
import {
  DamageLostRow,
  PeriodicalStockRow,
  RawMaterialConsumptionReport,
  RawMaterialReceiveReport,
  ReceiveReportType,
  RawMaterialStockRow,
  ReportResponse,
  StockBalanceFilter,
  StockOutReportFilter,
  StockReportLookups,
  SupplierReturnRow,
} from './report.models';

/** Calls the Stock Report API (Reports > Stock Report). Read failures with apiErrorMessage(). */
@Injectable({ providedIn: 'root' })
export class StockReportApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = AppConfig.apiUrl;

  getLookups(): Observable<StockReportLookups> {
    return this.http.get<StockReportLookups>(`${this.apiUrl}StockReports/Lookups`);
  }

  getRawMaterialStock(filter: {
    GroupId: number;
    RawMaterialId: number;
    LocationId: number;
    Balance: StockBalanceFilter;
  }): Observable<BackOfficeResult<ReportResponse<RawMaterialStockRow>>> {
    const params = new HttpParams({ fromObject: { ...filter } });
    return this.http.get<BackOfficeResult<ReportResponse<RawMaterialStockRow>>>(`${this.apiUrl}StockReports/RawMaterialStock`, { params });
  }

  /** Dates as yyyy-MM-dd. */
  getRawMaterialConsumption(filter: {
    FromDate: string;
    ToDate: string;
    GroupId: number;
    RawMaterialId: number;
    KitchenId: number;
    Summary: boolean;
  }): Observable<BackOfficeResult<RawMaterialConsumptionReport>> {
    const params = new HttpParams({ fromObject: { ...filter } });
    return this.http.get<BackOfficeResult<RawMaterialConsumptionReport>>(`${this.apiUrl}StockReports/RawMaterialConsumption`, { params });
  }

  /** Dates as yyyy-MM-dd. */
  getRawMaterialReceive(filter: {
    FromDate: string;
    ToDate: string;
    SupplierId: number;
    GroupId: number;
    RawMaterialId: number;
    Type: ReceiveReportType;
  }): Observable<BackOfficeResult<RawMaterialReceiveReport>> {
    const params = new HttpParams({ fromObject: { ...filter } });
    return this.http.get<BackOfficeResult<RawMaterialReceiveReport>>(`${this.apiUrl}StockReports/RawMaterialReceive`, { params });
  }

  getDamageLost(filter: StockOutReportFilter): Observable<BackOfficeResult<ReportResponse<DamageLostRow>>> {
    const params = new HttpParams({ fromObject: { ...filter } });
    return this.http.get<BackOfficeResult<ReportResponse<DamageLostRow>>>(`${this.apiUrl}StockReports/DamageLost`, { params });
  }

  getSupplierReturn(filter: StockOutReportFilter): Observable<BackOfficeResult<ReportResponse<SupplierReturnRow>>> {
    const params = new HttpParams({ fromObject: { ...filter } });
    return this.http.get<BackOfficeResult<ReportResponse<SupplierReturnRow>>>(`${this.apiUrl}StockReports/SupplierReturn`, { params });
  }

  /** Dates as yyyy-MM-dd; LocationId 9999 = warehouse, else the kitchen. */
  getPeriodicalStock(filter: {
    FromDate: string;
    ToDate: string;
    GroupId: number;
    RawMaterialId: number;
    LocationId: number;
  }): Observable<BackOfficeResult<ReportResponse<PeriodicalStockRow>>> {
    const params = new HttpParams({ fromObject: { ...filter } });
    return this.http.get<BackOfficeResult<ReportResponse<PeriodicalStockRow>>>(`${this.apiUrl}StockReports/PeriodicalStock`, { params });
  }
}
