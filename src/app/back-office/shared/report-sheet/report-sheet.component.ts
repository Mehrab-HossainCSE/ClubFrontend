import { DatePipe, DOCUMENT } from '@angular/common';
import { Component, OnDestroy, computed, effect, inject, input, signal } from '@angular/core';
import { apiAssetUrl } from '../api-asset-url';
import { ReportCompany, ReportFilter } from '../report.models';

const PAGE_STYLE_ID = 'report-page-style';

/**
 * The printed page of every HTML report: the Company Setup heading (logo, name, address, VAT no), the report
 * title, the filters used, and when and by whom it was made; the rows are projected inside.
 * Print hides the rest of the Back Office (styles.scss .print-report) and uses A4 in the given orientation.
 */
@Component({
  selector: 'app-report-sheet',
  imports: [DatePipe],
  templateUrl: './report-sheet.component.html',
  styleUrl: './report-sheet.component.scss',
})
export class ReportSheetComponent implements OnDestroy {
  private readonly document = inject(DOCUMENT);

  readonly title = input.required<string>();
  readonly company = input.required<ReportCompany>();
  readonly filters = input<ReportFilter[]>([]);
  readonly generatedAt = input<string>('');
  readonly generatedBy = input<string>('');
  readonly orientation = input<'portrait' | 'landscape'>('portrait');
  readonly printLabel = input('Print');

  readonly logoUrl = computed(() => apiAssetUrl(this.company().LogoUrl));
  /** Hides the logo when its file is missing on the server, instead of a broken picture. */
  readonly logoFailed = signal(false);

  constructor() {
    effect(() => {
      this.logoUrl();
      this.logoFailed.set(false);
    });
    // @page can't be scoped to a component: one style element while a report is on screen.
    effect(() => {
      let style = this.document.getElementById(PAGE_STYLE_ID) as HTMLStyleElement | null;
      if (!style) {
        style = this.document.createElement('style');
        style.id = PAGE_STYLE_ID;
        this.document.head.appendChild(style);
      }
      style.textContent = `@page { size: A4 ${this.orientation()}; margin: 10mm; }`;
    });
  }

  print(): void {
    window.print();
  }

  ngOnDestroy(): void {
    this.document.getElementById(PAGE_STYLE_ID)?.remove();
  }
}
