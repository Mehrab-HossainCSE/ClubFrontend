import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../../core/services/app-config';
import { ApiResponse } from '../../shared/front-office.models';

// Shapes of the PrintMonitor API (ClubManagement.Models.BackgroundService).

export type PrintServiceState = 'Off' | 'Starting' | 'Running' | 'Standby' | 'Error';
export type PrintLogLevel = 'Info' | 'Printed' | 'Warning' | 'Error';

export interface FailedPrint {
  Type: string;
  Invoice: string;
  OrderNo: string;
  Kitchen: string | null;
  Printer: string | null;
  Reason: string;
  Advice: string | null;
  Attempts: number;
  FirstFailedAt: string;
  NextTryAt: string;
}

export interface PrinterHealth {
  Name: string;
  UsedBy: string[];
  Ok: boolean;
  Status: string;
  Advice: string | null;
  QueuedJobs: number;
}

export interface PrintServiceStatus {
  State: PrintServiceState;
  Problem: string | null;
  Advice: string | null;
  ServerTime: string;
  StartedAt: string;
  LastCheckAt: string | null;
  LastPrintedAt: string | null;
  PendingInvoices: number;
  PendingKots: number;
  PrintedToday: number;
  Server: string;
  Account: string;
  LogFolder: string;
  LogProblem: string | null;
  TestFolder: string | null;
  Failed: FailedPrint[];
  Printers: PrinterHealth[];
  PrintersProblem: string | null;
}

export interface PrintLogEntry {
  Time: string;
  Level: PrintLogLevel;
  Type: string;
  Message: string;
  Advice: string | null;
  Invoice: string | null;
  OrderNo: string | null;
  Kitchen: string | null;
  Printer: string | null;
  Detail: string | null;
}

/** Calls api/PrintMonitor/*: the print service that prints invoices and KOTs on the web server. */
@Injectable({ providedIn: 'root' })
export class PrintMonitorService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${AppConfig.apiUrl}PrintMonitor/`;

  getStatus(): Observable<PrintServiceStatus> {
    return this.http.get<PrintServiceStatus>(`${this.baseUrl}Status`);
  }

  /** The log of a day (yyyy-MM-dd), newest first. */
  getLog(date: string): Observable<PrintLogEntry[]> {
    return this.http.get<PrintLogEntry[]>(`${this.baseUrl}Log`, { params: { date } });
  }

  retry(): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(`${this.baseUrl}Retry`, {});
  }

  testPrint(printer: string): Observable<ApiResponse> {
    return this.http.post<ApiResponse>(`${this.baseUrl}TestPrint`, { Printer: printer });
  }
}
