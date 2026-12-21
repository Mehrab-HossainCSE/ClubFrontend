import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult } from './back-office.models';
import {
  DayCloseLoad,
  MemberTopupInit,
  SaveMemberTopupRequest,
  TopupMemberDetail,
  TopupMemberSearch,
  TopupReceipt,
} from './posting.models';

/** Calls the Member Topup and Day Close APIs. Read failures with apiErrorMessage(). */
@Injectable({ providedIn: 'root' })
export class PostingApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = AppConfig.apiUrl;

  // ---------- Member Topup ----------

  getTopupInit(): Observable<MemberTopupInit> {
    return this.http.get<MemberTopupInit>(`${this.apiUrl}MemberTopup/Init`);
  }

  findTopupMember(card: string): Observable<BackOfficeResult<TopupMemberSearch>> {
    return this.http.get<BackOfficeResult<TopupMemberSearch>>(`${this.apiUrl}MemberTopup/Find`, { params: { card } });
  }

  getTopupMember(id: string): Observable<BackOfficeResult<TopupMemberDetail>> {
    return this.http.get<BackOfficeResult<TopupMemberDetail>>(`${this.apiUrl}MemberTopup/Member`, { params: { id } });
  }

  saveTopup(request: SaveMemberTopupRequest): Observable<BackOfficeResult<TopupReceipt>> {
    return this.http.post<BackOfficeResult<TopupReceipt>>(`${this.apiUrl}MemberTopup/Save`, request);
  }

  // ---------- Day Close ----------

  loadDayClose(date: string): Observable<BackOfficeResult<DayCloseLoad>> {
    return this.http.get<BackOfficeResult<DayCloseLoad>>(`${this.apiUrl}DayClose/Load`, { params: { date } });
  }

  postDayClose(date: string): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}DayClose/Post`, { Date: date });
  }
}
