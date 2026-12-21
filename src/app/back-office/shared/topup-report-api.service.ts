import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult } from './back-office.models';

export interface TopupReportUser {
  UserId: string;
  Name: string;
}

export interface TopupReportCompany {
  CompanyName: string;
  CompanyAddress: string;
  VATRegNo: string;
  LogoUrl: string;
}

export interface TopupReportResponse<T> {
  Company: TopupReportCompany;
  GeneratedAt: string;
  GeneratedBy: string;
  Rows: T[];
}

export interface TopupReportFilter {
  FromDate: string;
  ToDate: string;
  UserId: string;
}

export interface TopupDetailRow {
  CustomerLedgerID: number;
  Amount: number;
  Dates: string | null;
  UpdateBy: string;
  username: string;
  Title: string;
  CusName: string;
  CardNo: string;
  MembershipNO: string;
  Phone: string;
  TOPUPID: string;
  PayType: string;
  BankCreditCardName: string;
  ChequeCardNo: string;
  LogInName: string;
}

export interface TopupSummaryRow {
  UserId: string;
  UserName: string;
  TopupCount: number;
  TotalAmount: number;
}

export interface TopupCashCardRow {
  Amount: number;
  Dates: string | null;
  TOPUPID: string;
  PayType: string;
  BankCreditCardName: string;
  ChequeCardNo: string;
  userid: string;
  username: string;
}

export interface RefundReportRow {
  CustomerLedgerID: number;
  Amount: number;
  Dates: string | null;
  UpdateBy: string;
  username: string;
  Title: string;
  CusName: string;
  CardNo: string;
  MembershipNO: string;
  Phone: string;
  RefundId: string;
  PayType: string;
  BankCreditCardName: string;
  ChequeCardNo: string;
  Notes: string;
  LogInName: string;
}

@Injectable({ providedIn: 'root' })
export class TopupReportApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${AppConfig.apiUrl}TopupReports/`;

  getUsers(): Observable<TopupReportUser[]> {
    return this.http.get<TopupReportUser[]>(`${this.apiUrl}Users`);
  }

  getDetails(filter: TopupReportFilter): Observable<BackOfficeResult<TopupReportResponse<TopupDetailRow>>> {
    return this.http.get<BackOfficeResult<TopupReportResponse<TopupDetailRow>>>(`${this.apiUrl}Details`, {
      params: new HttpParams({ fromObject: { ...filter } }),
    });
  }

  getSummary(filter: TopupReportFilter): Observable<BackOfficeResult<TopupReportResponse<TopupSummaryRow>>> {
    return this.http.get<BackOfficeResult<TopupReportResponse<TopupSummaryRow>>>(`${this.apiUrl}Summary`, {
      params: new HttpParams({ fromObject: { ...filter } }),
    });
  }

  getCashCard(filter: TopupReportFilter): Observable<BackOfficeResult<TopupReportResponse<TopupCashCardRow>>> {
    return this.http.get<BackOfficeResult<TopupReportResponse<TopupCashCardRow>>>(`${this.apiUrl}CashCard`, {
      params: new HttpParams({ fromObject: { ...filter } }),
    });
  }

  getRefunds(filter: TopupReportFilter): Observable<BackOfficeResult<TopupReportResponse<RefundReportRow>>> {
    return this.http.get<BackOfficeResult<TopupReportResponse<RefundReportRow>>>(`${this.apiUrl}Refunds`, {
      params: new HttpParams({ fromObject: { ...filter } }),
    });
  }
}
