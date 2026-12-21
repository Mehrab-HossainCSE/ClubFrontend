import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult } from './back-office.models';
import { ReportCompany, ReportOption } from './report.models';

/** Action of SalesReportsController, one per report. */
export type SalesReportKind =
  | 'SalesSummary'
  | 'SalesDetails'
  | 'WaiterWise'
  | 'ItemWise'
  | 'CategoryWise'
  | 'MonthWise'
  | 'TopSeller'
  | 'WorstSeller'
  | 'TimeWise'
  | 'MemberSales'
  | 'AreaWise'
  | 'SalesVoid'
  | 'ProductionVsSale'
  | 'PaidUnpaid';

/** "All" for the filters whose key is text (category, item, waiter, area, member), as the legacy procedures expect. */
export const ALL_TEXT = 'ALL';

export interface SalesReportOption {
  Id: string;
  Name: string;
}

export interface SalesReportLookups {
  Categories: SalesReportOption[];
  Items: (SalesReportOption & { CategoryId: string })[];
  Kitchens: ReportOption[];
  /** Dine In, Take Away... */
  ServiceTypes: ReportOption[];
  Waiters: SalesReportOption[];
  Areas: string[];
}

export interface SalesReportMember {
  PrvCusId: string;
  CusName: string;
  MembershipNo: string;
  CardNo: string;
  MemberTypeId: number;
  ActiveStatusId: number;
}

export interface SalesReportMemberLookups {
  Members: SalesReportMember[];
  MemberTypes: ReportOption[];
  ActiveStatuses: ReportOption[];
}

/** Filters of a generated report (dates as yyyy-MM-dd, times as HH:mm); each report sends its own. */
export type SalesReportQuery = Record<string, string | number>;

export type SalesReportColumnKind = 'text' | 'number' | 'quantity' | 'decimal4' | 'money' | 'date' | 'datetime';
export type SalesReportCell = string | number | null;

export interface SalesReportLine {
  Kind: 'group' | 'row' | 'subtotal';
  /** 0 = outer group. */
  Level: number;
  Label: string | null;
  /** The group started on an earlier page. */
  Continued: boolean;
  Cells: SalesReportCell[] | null;
}

export interface SalesReportChart {
  Title: string;
  Kind: 'money' | 'quantity';
  Points: { Label: string; Value: number }[];
}

/** Which part of a report to send. Refresh: read the database again instead of using the rows read when it was generated. */
export interface SalesReportPaging {
  Page: number;
  PageSize: number;
  /** Every row on one page, for printing. */
  AllPages?: boolean;
  Refresh?: boolean;
}

/** One page of a report. Totals always cover the whole report. */
export interface SalesReportPage {
  Company: ReportCompany;
  GeneratedAt: string;
  GeneratedBy: string;
  Title: string;
  Landscape: boolean;
  Columns: { Title: string; Kind: SalesReportColumnKind }[];
  Lines: SalesReportLine[];
  GrandTotal: SalesReportCell[] | null;
  /** Amounts under the grand total, e.g. VAT. */
  Summary: { Label: string; Amount: number }[];
  /** On the first page only. */
  Charts: SalesReportChart[];
  TotalRows: number;
  Page: number;
  PageSize: number;
  PageCount: number;
  /** False when the report has too many rows to print at once. */
  CanPrintAll: boolean;
}

@Injectable({ providedIn: 'root' })
export class SalesReportApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${AppConfig.apiUrl}SalesReports/`;

  getLookups(): Observable<SalesReportLookups> {
    return this.http.get<SalesReportLookups>(`${this.apiUrl}Lookups`);
  }

  getMemberLookups(): Observable<SalesReportMemberLookups> {
    return this.http.get<SalesReportMemberLookups>(`${this.apiUrl}MemberLookups`);
  }

  getReport(kind: SalesReportKind, query: SalesReportQuery, paging: SalesReportPaging): Observable<BackOfficeResult<SalesReportPage>> {
    return this.http.get<BackOfficeResult<SalesReportPage>>(`${this.apiUrl}${kind}`, {
      params: new HttpParams({ fromObject: { ...query, ...paging } }),
    });
  }
}
