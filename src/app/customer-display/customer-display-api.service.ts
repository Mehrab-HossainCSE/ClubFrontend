import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../core/services/app-config';

/** KOTProcessing.KOTStatus values the display shows. */
export type CustomerDisplayStatus = 'NEW' | 'PROCESSING' | 'COMPLETE';

/** One row of the legacy grid (ClubManagement.Models.CustomerDisplay.CustomerDisplayOrderDto). */
export interface CustomerDisplayOrder {
  Kot: string;
  /** Last 4 digits of the KOT without leading zeros, as legacy. */
  KotNumber: string;
  Status: CustomerDisplayStatus | string;
  /** Order Received, Being Prepared, Ready to Serve. */
  StatusText: string;
  MemberName: string;
  MembershipNo: string;
  TableNo: string;
  Area: string;
  OrderTime: string | null;
}

export interface CustomerDisplayData {
  Orders: CustomerDisplayOrder[];
  LoadedAt: string;
}

@Injectable({ providedIn: 'root' })
export class CustomerDisplayApiService {
  private readonly http = inject(HttpClient);

  /** Today's open orders (legacy frmCustomerDisplayNew). */
  getOrders(): Observable<CustomerDisplayData> {
    return this.http.get<CustomerDisplayData>(`${AppConfig.apiUrl}CustomerDisplay/Orders`);
  }
}
