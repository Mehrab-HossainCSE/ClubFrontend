import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { apiErrorMessage } from '../../../core/services/api-error';
import { BackOfficeResult } from '../back-office.models';
import { PagerComponent } from '../pager/pager.component';
import { displayDate } from '../report-format';
import { ReportSheetComponent } from '../report-sheet/report-sheet.component';
import { ReportFilter } from '../report.models';
import { SalesReportCell, SalesReportColumnKind, SalesReportPage, SalesReportPaging } from '../sales-report-api.service';

const FORBIDDEN = 'Your account does not have access to this report.';
const FAILED = "Couldn't make the report. Try again.";

const NUMERIC: SalesReportColumnKind[] = ['number', 'quantity', 'decimal4', 'money'];
const MONEY = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const QUANTITY = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
const DECIMAL_4 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });
const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });

/** Asks the API for a part of one report; the filters are fixed inside, so every page belongs to the same report. */
export type ReportLoader = (paging: SalesReportPaging) => Observable<BackOfficeResult<SalesReportPage>>;

interface TableCell {
  text: string;
  numeric: boolean;
  negative: boolean;
}

interface TableLine {
  kind: 'group' | 'row' | 'subtotal';
  level: number;
  label: string;
  /** Columns under the label of a total line; its cells follow. */
  labelSpan: number;
  cells: TableCell[];
}

/**
 * A report the API groups, totals and cuts into pages: the printed sheet with its table, the pager, and printing of one
 * page or of all of them. The page with the filters calls generate(); what it puts inside is shown above the table.
 */
@Component({
  selector: 'app-paged-report',
  imports: [PagerComponent, ReportSheetComponent],
  templateUrl: './paged-report.component.html',
  styleUrl: './paged-report.component.scss',
})
export class PagedReportComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  /** Shown instead of the table when the report has no rows. */
  readonly emptyText = input('No data found for this period.');

  readonly isGenerating = signal(false);
  readonly isLoadingPage = signal(false);
  readonly error = signal('');
  readonly report = signal<SalesReportPage | null>(null);
  readonly pageSize = signal(50);
  /** The report on screen holds every row, for printing. */
  readonly isPrintingAll = signal(false);
  /** Every row is being loaded and laid out; thousands of rows take a few seconds. */
  readonly isPreparingPrint = signal(false);
  readonly isBusy = computed(() => this.isGenerating() || this.isLoadingPage() || this.isPreparingPrint());

  /** The report on screen; its other pages come from it too, whatever the filters say by then. */
  private loader: ReportLoader | null = null;
  private readonly filters = signal<ReportFilter[]>([]);
  private readonly reportTop = viewChild<ElementRef<HTMLElement>>('reportTop');

  readonly reportFilters = computed<ReportFilter[]>(() => {
    const report = this.report();
    return report && report.PageCount > 1 && !this.isPrintingAll()
      ? [...this.filters(), { label: 'Page', value: `${report.Page} of ${report.PageCount}` }]
      : this.filters();
  });

  readonly lines = computed<TableLine[]>(() => {
    const report = this.report();
    return (report?.Lines ?? []).map((line) => {
      const cells = line.Cells ?? [];
      const labelSpan = line.Kind === 'subtotal' ? this.labelSpan(cells) : 0;
      return {
        kind: line.Kind,
        level: line.Level,
        label: `${line.Label ?? ''}${line.Continued ? ' (continued)' : ''}`,
        labelSpan,
        cells: cells.slice(labelSpan).map((cell, i) => this.tableCell(cell, report!.Columns[labelSpan + i].Kind)),
      };
    });
  });

  readonly grandTotal = computed(() => {
    const report = this.report();
    if (!report?.GrandTotal) {
      return null;
    }
    const labelSpan = this.labelSpan(report.GrandTotal);
    return {
      label: report.PageCount > 1 && !this.isPrintingAll() ? 'Grand total (all pages)' : 'Grand total',
      labelSpan,
      cells: report.GrandTotal.slice(labelSpan).map((cell, i) => this.tableCell(cell, report.Columns[labelSpan + i].Kind)),
    };
  });

  /** Reads the report again and shows its first page. `filters` are printed under the title. */
  generate(loader: ReportLoader, filters: ReportFilter[]): void {
    if (this.isBusy()) {
      return;
    }
    this.error.set('');
    this.isGenerating.set(true);
    loader({ Page: 1, PageSize: this.pageSize(), Refresh: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.isGenerating.set(false);
          if (!result.Data) {
            this.error.set(result.Messages?.[0] ?? FAILED);
            return;
          }
          this.loader = loader;
          this.filters.set(filters);
          this.report.set(result.Data);
        },
        error: (error) => {
          this.isGenerating.set(false);
          this.error.set(apiErrorMessage(error, FAILED, FORBIDDEN));
        },
      });
  }

  money(amount: number): string {
    return MONEY.format(amount);
  }

  goToPage(page: number): void {
    this.loadPage(page, this.pageSize());
  }

  /** Keeps the first row on screen in view. */
  changePageSize(pageSize: number): void {
    const report = this.report();
    const firstRow = report ? (report.Page - 1) * report.PageSize : 0;
    this.loadPage(Math.floor(firstRow / pageSize) + 1, pageSize);
  }

  /** Loads every row, prints them, and goes back to the page on screen. */
  printAll(): void {
    const page = this.report();
    if (!page || !this.loader || this.isBusy()) {
      return;
    }
    this.error.set('');
    this.isPreparingPrint.set(true);
    this.loader({ Page: 1, PageSize: this.pageSize(), AllPages: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.isPreparingPrint.set(false);
          if (!result.Data) {
            this.error.set(result.Messages?.[0] ?? FAILED);
            return;
          }
          this.isPrintingAll.set(true);
          this.report.set(result.Data);
          const window = this.document.defaultView!;
          window.addEventListener(
            'afterprint',
            () => {
              this.report.set(page);
              this.isPrintingAll.set(false);
            },
            { once: true },
          );
          afterNextRender(() => window.print(), { injector: this.injector });
        },
        error: (error) => this.pageFailed(error),
      });
  }

  // ---------- Private ----------

  private loadPage(page: number, pageSize: number): void {
    if (!this.loader || this.isBusy()) {
      return;
    }
    this.error.set('');
    this.isLoadingPage.set(true);
    this.loader({ Page: page, PageSize: pageSize })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.isLoadingPage.set(false);
          if (!result.Data) {
            this.error.set(result.Messages?.[0] ?? FAILED);
            return;
          }
          this.pageSize.set(pageSize);
          this.report.set(result.Data);
          const top = this.reportTop()?.nativeElement;
          top?.focus({ preventScroll: true });
          top?.scrollIntoView({ block: 'start' });
          top?.querySelector('.report-body')?.scrollTo({ top: 0 }); // the rows scroll inside the sheet
        },
        error: (error) => this.pageFailed(error),
      });
  }

  private pageFailed(error: unknown): void {
    this.isLoadingPage.set(false);
    this.isPreparingPrint.set(false);
    this.error.set(apiErrorMessage(error, "Couldn't load the page. Try again.", FORBIDDEN));
  }

  /** The label of a total line covers the columns before the first total. */
  private labelSpan(cells: SalesReportCell[]): number {
    const first = cells.findIndex((c) => c !== null);
    return first < 0 ? cells.length : Math.max(1, first);
  }

  private tableCell(cell: SalesReportCell, kind: SalesReportColumnKind): TableCell {
    const numeric = NUMERIC.includes(kind);
    if (cell === null || cell === '') {
      return { text: '', numeric, negative: false };
    }
    let text = String(cell);
    if (kind === 'money') {
      text = MONEY.format(Number(cell));
    } else if (kind === 'quantity' || kind === 'number' || kind === 'decimal4') {
      text = (kind === 'decimal4' ? DECIMAL_4 : QUANTITY).format(Number(cell));
    } else if (kind === 'date') {
      text = displayDate(text);
    } else if (kind === 'datetime') {
      text = `${displayDate(text)}, ${TIME.format(new Date(text))}`;
    }
    return { text, numeric, negative: numeric && Number(cell) < 0 };
  }
}
