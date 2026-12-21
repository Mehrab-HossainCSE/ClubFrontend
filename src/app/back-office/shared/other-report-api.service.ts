import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult } from './back-office.models';
import { MemberLedgerMember } from './member-statement-api.service';
import { SalesReportPage, SalesReportPaging } from './sales-report-api.service';

/** Dates as yyyy-MM-dd; ALL = no filter. */
export interface MemberBalanceFilter {
  /** False = legacy Balance Report, true = Balance Report 2. */
  WithSales: boolean;
  /** Everything up to today; the dates are not used. */
  UpToDate: boolean;
  FromDate: string;
  ToDate: string;
  MemberId: string;
  CardNo: string;
  Category: string;
  Status: 'ALL' | 'Active' | 'Inactive';
  Type: 'ALL' | 'Debit' | 'Credit';
}

export interface MemberBalanceLookups {
  Members: MemberLedgerMember[];
  Categories: string[];
}

/** An unpaid invoice that can be merged. */
export interface MergeableInvoice {
  Invoice: string;
  SaleDT: string;
  Area: string;
  MembershipNo: string;
  CusName: string;
  NetAmount: number;
}

export interface Reconciliation {
  No: string;
  Date: string | null;
  /** Raw materials counted in it. */
  Items: number;
}

/** Dates as yyyy-MM-dd; ALL = no filter. */
export interface QbLogFilter {
  /** False = legacy Details, true = legacy Summary. */
  Summary: boolean;
  FromDate: string;
  ToDate: string;
  TransactionType: string;
  /** The QuickBooks status code; '' = all. */
  StatusCode: string;
}

/** Dates as yyyy-MM-dd; ALL = no filter. */
export interface MessageLogFilter {
  /** False = legacy SMS LOG, true = legacy EMAIL LOG. */
  Email: boolean;
  FromDate: string;
  ToDate: string;
  Status: 'ALL' | 'Success' | 'Failure';
  MemberId: string;
  CardNo: string;
}

/** Member Balance Report, Merged Invoice Print, Reconciliation comparison Report, QB Log Report and SMS Log Report (OtherReportsController). */
@Injectable({ providedIn: 'root' })
export class OtherReportApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${AppConfig.apiUrl}OtherReports/`;

  getMemberBalanceLookups(): Observable<MemberBalanceLookups> {
    return this.http.get<MemberBalanceLookups>(`${this.apiUrl}MemberBalanceLookups`);
  }

  getMemberBalance(filter: MemberBalanceFilter, paging: SalesReportPaging): Observable<BackOfficeResult<SalesReportPage>> {
    return this.http.get<BackOfficeResult<SalesReportPage>>(`${this.apiUrl}MemberBalance`, {
      params: new HttpParams({ fromObject: { ...filter, ...paging } }),
    });
  }

  getUnpaidInvoices(cardNo: string, fromDate: string, toDate: string): Observable<BackOfficeResult<MergeableInvoice[]>> {
    return this.http.get<BackOfficeResult<MergeableInvoice[]>>(`${this.apiUrl}UnpaidInvoices`, { params: { cardNo, fromDate, toDate } });
  }

  getMergedInvoice(invoices: string[], paging: SalesReportPaging): Observable<BackOfficeResult<SalesReportPage>> {
    return this.http.post<BackOfficeResult<SalesReportPage>>(`${this.apiUrl}MergedInvoice`, { Invoices: invoices, ...paging });
  }

  /** Latest first. */
  getReconciliations(): Observable<Reconciliation[]> {
    return this.http.get<Reconciliation[]>(`${this.apiUrl}Reconciliations`);
  }

  getReconciliationComparison(latestNo: string, previousNo: string, paging: SalesReportPaging): Observable<BackOfficeResult<SalesReportPage>> {
    return this.http.get<BackOfficeResult<SalesReportPage>>(`${this.apiUrl}ReconciliationComparison`, {
      params: new HttpParams({ fromObject: { LatestNo: latestNo, PreviousNo: previousNo, ...paging } }),
    });
  }

  getQbLog(filter: QbLogFilter, paging: SalesReportPaging): Observable<BackOfficeResult<SalesReportPage>> {
    return this.http.get<BackOfficeResult<SalesReportPage>>(`${this.apiUrl}QbLog`, {
      params: new HttpParams({ fromObject: { ...filter, ...paging } }),
    });
  }

  getMessageLogMembers(): Observable<MemberLedgerMember[]> {
    return this.http.get<MemberLedgerMember[]>(`${this.apiUrl}MessageLogMembers`);
  }

  getMessageLog(filter: MessageLogFilter, paging: SalesReportPaging): Observable<BackOfficeResult<SalesReportPage>> {
    return this.http.get<BackOfficeResult<SalesReportPage>>(`${this.apiUrl}MessageLog`, {
      params: new HttpParams({ fromObject: { ...filter, ...paging } }),
    });
  }
}
