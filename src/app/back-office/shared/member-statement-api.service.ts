import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult } from './back-office.models';
import { SalesReportPage, SalesReportPaging } from './sales-report-api.service';

/** Summary = Member Ledger Report, Details = Member Sales Details Report. */
export type MemberLedgerType = 'Summary' | 'Details';

/** Dates as yyyy-MM-dd. */
export interface MemberLedgerFilter {
  MemberId: string;
  FromDate: string;
  ToDate: string;
  Type: MemberLedgerType;
}

export interface MemberLedgerMember {
  PrvCusId: string;
  CusName: string;
  MembershipNo: string;
  CardNo: string;
}

export interface MemberLedgerLookups {
  Members: MemberLedgerMember[];
  /** False while the server has no mail account: reports can be viewed but not sent. */
  IsEmailReady: boolean;
}

export interface MemberLedgerRecipient {
  /** The member's address (or addresses); empty when there is none. */
  Email: string;
  /** Why nothing can be sent to this member; empty when it can. */
  Problem: string;
}

/** Member Contribution Report and Email Member Ledger (MemberStatementsController). */
@Injectable({ providedIn: 'root' })
export class MemberStatementApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${AppConfig.apiUrl}MemberStatements/`;

  getContribution(filter: { Year: number; Month: number }, paging: SalesReportPaging): Observable<BackOfficeResult<SalesReportPage>> {
    return this.http.get<BackOfficeResult<SalesReportPage>>(`${this.apiUrl}Contribution`, {
      params: new HttpParams({ fromObject: { ...filter, ...paging } }),
    });
  }

  getLookups(): Observable<MemberLedgerLookups> {
    return this.http.get<MemberLedgerLookups>(`${this.apiUrl}Lookups`);
  }

  getRecipient(memberId: string): Observable<BackOfficeResult<MemberLedgerRecipient>> {
    return this.http.get<BackOfficeResult<MemberLedgerRecipient>>(`${this.apiUrl}Recipient`, { params: { memberId } });
  }

  getLedger(filter: MemberLedgerFilter, paging: SalesReportPaging): Observable<BackOfficeResult<SalesReportPage>> {
    return this.http.get<BackOfficeResult<SalesReportPage>>(`${this.apiUrl}Ledger`, {
      params: new HttpParams({ fromObject: { ...filter, ...paging } }),
    });
  }

  /** Mails the report to the member as a PDF. */
  sendLedger(mail: MemberLedgerFilter & { Subject: string; Body: string }): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}SendLedger`, mail);
  }
}
