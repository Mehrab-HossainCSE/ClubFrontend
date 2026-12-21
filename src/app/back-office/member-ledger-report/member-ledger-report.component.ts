import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AppConfig } from '../../core/services/app-config';
import { isoDate } from '../shared/report-format';
import { ReportSheetComponent } from '../shared/report-sheet/report-sheet.component';

interface Member { PrvCusID: string; CusName: string; MembershipNO: string; CardNo: string; }
interface LedgerRow { CustomerLedgerID: number; PrvCusID: string; Amount: number | null; Description: string; Dates: string | null; Title: string; CusName: string; CardNo: string; MembershipNO: string; Phone: string; TOPUPID: string; PayType: string; BankCreditCardName: string; ChequeCardNo: string; Balance: number | null; Amount2: number | null; Notes: string; }
interface Report { Company: { CompanyName: string; CompanyAddress: string; VATRegNo: string; LogoUrl: string }; GeneratedAt: string; GeneratedBy: string; Rows: LedgerRow[]; }
const PAGE_SIZE = 25;

@Component({ selector: 'app-member-ledger-report', imports: [FormsModule, DecimalPipe, DatePipe, ReportSheetComponent], templateUrl: './member-ledger-report.component.html' })
export class MemberLedgerReportComponent {
  private readonly http = inject(HttpClient);
  private readonly url = AppConfig.apiUrl + 'MemberLedgerReports/';
  readonly members = signal<Member[]>([]); readonly report = signal<Report | null>(null); readonly error = signal('');
  readonly customerId = signal('ALL'); readonly cardNo = signal(''); readonly fromDate = signal(isoDate()); readonly toDate = signal(isoDate()); readonly page = signal(1);
  readonly pages = computed(() => Math.max(1, Math.ceil((this.report()?.Rows.length ?? 0) / PAGE_SIZE)));
  readonly pageNumbers = computed(() => Array.from({ length: this.pages() }, (_, i) => i + 1));
  readonly visible = computed(() => (this.report()?.Rows ?? []).slice((this.page() - 1) * PAGE_SIZE, this.page() * PAGE_SIZE));
  constructor() { this.http.get<Member[]>(this.url + 'Members').subscribe({ next: x => this.members.set(x), error: () => this.error.set('Could not load members.') }); }
  generate(): void {
    const params = new HttpParams().set('CustomerId', this.customerId()).set('CardNo', this.cardNo()).set('FromDate', this.fromDate()).set('ToDate', this.toDate());
    this.error.set(''); this.page.set(1);
    this.http.get<Report>(this.url + 'Report', { params }).subscribe({ next: x => this.report.set(x), error: e => { this.report.set(null); this.error.set(e?.error?.message ?? e?.error ?? 'Could not load the member ledger report.'); } });
  }
  setPage(p: number): void { this.page.set(Math.max(1, Math.min(this.pages(), p))); }
}
