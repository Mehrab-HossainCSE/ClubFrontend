import { DecimalPipe, DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AppConfig } from '../../core/services/app-config';
import { ReportSheetComponent } from '../shared/report-sheet/report-sheet.component';

interface MemberRow { PrvCusID: string; CusCategory: string; CusName: string; Phone: string; Email: string; Address: string; City: string; ClubName: string; CardNo: string; MembershipNO: string; Active: string; BalanceAmount: number | null; ExpireDate: string | null; Picture: string | null; }
interface Report { Company: { CompanyName: string; CompanyAddress: string; VATRegNo: string; LogoUrl: string }; GeneratedAt: string; GeneratedBy: string; Rows: MemberRow[]; }
const PAGE_SIZE = 25;

@Component({ selector: 'app-member-report', imports: [FormsModule, DecimalPipe, DatePipe, ReportSheetComponent], templateUrl: './member-report.component.html' })
export class MemberReportComponent {
  private readonly http = inject(HttpClient);
  private readonly url = AppConfig.apiUrl + 'MemberReports/';
  readonly categories = signal<string[]>([]); readonly report = signal<Report | null>(null); readonly error = signal('');
  readonly category = signal('-1'); readonly search = signal(''); readonly active = signal('ALL'); readonly noImage = signal(false); readonly page = signal(1);
  readonly pages = computed(() => Math.max(1, Math.ceil((this.report()?.Rows.length ?? 0) / PAGE_SIZE)));
  readonly pageNumbers = computed(() => Array.from({ length: this.pages() }, (_, i) => i + 1));
  readonly visible = computed(() => (this.report()?.Rows ?? []).slice((this.page() - 1) * PAGE_SIZE, this.page() * PAGE_SIZE));
  constructor() { this.http.get<string[]>(this.url + 'Categories').subscribe({ next: x => this.categories.set(x), error: () => this.error.set('Could not load member categories.') }); }
  generate(): void {
    const params = new HttpParams().set('Category', this.category()).set('Search', this.search()).set('Active', this.active()).set('NoImage', this.noImage());
    this.error.set(''); this.page.set(1);
    this.http.get<Report>(this.url + 'Report', { params }).subscribe({ next: x => this.report.set(x), error: () => { this.report.set(null); this.error.set('Could not load the member report.'); } });
  }
  setPage(p: number): void { this.page.set(Math.max(1, Math.min(this.pages(), p))); }
}
