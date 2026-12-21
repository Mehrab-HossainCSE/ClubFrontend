import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeResult } from './back-office.models';
import { RawMaterialConsumptionReport } from './report.models';

/** "All members" in the legacy member filter. */
export const ALL_MEMBERS = 'ALL';

/** A master member for the filter (legacy CLHelper.SelectAllMasterMember). */
export interface MemberConsumptionReportMember {
  PrvCusId: string;
  CusName: string;
  MembershipNo: string;
  CardNo: string;
}

/** The R002 report shape, with the member it was made for (null = all members). */
export interface MemberConsumptionReport extends RawMaterialConsumptionReport {
  Member: MemberConsumptionReportMember | null;
}

/** Calls the Member Wise Consumption Report API (R033). Read failures with apiErrorMessage(). */
@Injectable({ providedIn: 'root' })
export class MemberConsumptionReportApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = AppConfig.apiUrl;

  getMembers(): Observable<MemberConsumptionReportMember[]> {
    return this.http.get<MemberConsumptionReportMember[]>(`${this.apiUrl}MemberConsumptionReports/Members`);
  }

  /** Dates as yyyy-MM-dd. */
  getReport(filter: {
    FromDate: string;
    ToDate: string;
    GroupId: number;
    RawMaterialId: number;
    KitchenId: number;
    PrvCusId: string;
    Summary: boolean;
  }): Observable<BackOfficeResult<MemberConsumptionReport>> {
    const params = new HttpParams({ fromObject: { ...filter } });
    return this.http.get<BackOfficeResult<MemberConsumptionReport>>(`${this.apiUrl}MemberConsumptionReports/Report`, { params });
  }
}
