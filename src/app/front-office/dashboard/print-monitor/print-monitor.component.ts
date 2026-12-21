import { DatePipe, formatDate } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { apiErrorMessage } from '../../shared/api-error';
import { PrintLogEntry, PrintLogLevel, PrintMonitorService, PrintServiceState, PrintServiceStatus } from './print-monitor.service';

const REFRESH_MS = 10_000;
/** A busy day has thousands of entries; the search finds the older ones. */
const LOG_ROWS = 200;

function today(): string {
  return formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
}

/** Print service on the dashboard: is it running, which tickets did not print and why, the printers, and the log. */
@Component({
  selector: 'app-print-monitor',
  imports: [DatePipe],
  templateUrl: './print-monitor.component.html',
})
export class PrintMonitorComponent implements OnInit {
  private readonly api = inject(PrintMonitorService);

  readonly stateBadge: Record<PrintServiceState, string> = {
    Running: 'text-bg-success',
    Error: 'text-bg-danger',
    Standby: 'text-bg-warning',
    Off: 'text-bg-warning',
    Starting: 'text-bg-secondary',
  };
  readonly levelBadge: Record<PrintLogLevel, string> = {
    Printed: 'text-bg-success',
    Warning: 'text-bg-warning',
    Error: 'text-bg-danger',
    Info: 'text-bg-secondary',
  };

  readonly status = signal<PrintServiceStatus | null>(null);
  readonly isLoading = signal(false);
  readonly loadError = signal('');

  readonly isRetrying = signal(false);
  readonly retryMessage = signal('');
  readonly retryError = signal('');

  /** Name of the printer a test ticket is being sent to. */
  readonly testing = signal('');
  readonly testMessage = signal('');
  readonly testError = signal('');

  readonly logDate = signal(today());
  readonly logLevel = signal('');
  readonly logSearch = signal('');
  readonly log = signal<PrintLogEntry[] | null>(null);
  readonly logError = signal('');

  readonly filteredLog = computed(() => {
    const level = this.logLevel();
    const search = this.logSearch().trim().toLowerCase();
    return (this.log() ?? []).filter(
      (e) =>
        (!level || (level === 'Problems' ? e.Level === 'Error' || e.Level === 'Warning' : e.Level === level)) &&
        (!search ||
          [e.Type, e.Invoice, e.OrderNo, e.Kitchen, e.Printer, e.Message].some((text) => text?.toLowerCase().includes(search)))
    );
  });
  readonly shownLog = computed(() => this.filteredLog().slice(0, LOG_ROWS));

  constructor() {
    const timer = setInterval(() => {
      if (!document.hidden) this.refresh();
    }, REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  ngOnInit(): void {
    this.refresh();
  }

  refresh(): void {
    if (this.isLoading()) return;
    this.isLoading.set(true);
    this.api.getStatus().subscribe({
      next: (status) => {
        this.status.set(status);
        this.loadError.set('');
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the print service status. Try again."));
        this.isLoading.set(false);
      },
    });
    // The log of an earlier day no longer changes.
    if (this.logDate() === today() || !this.log()) this.loadLog();
  }

  chooseDate(date: string): void {
    if (!date) return;
    this.logDate.set(date);
    this.log.set(null);
    this.loadLog();
  }

  retry(): void {
    this.isRetrying.set(true);
    this.retryMessage.set('');
    this.retryError.set('');
    this.api.retry().subscribe({
      next: (result) => {
        this.retryMessage.set(result.Messages[0] ?? '');
        this.isRetrying.set(false);
      },
      error: (error) => {
        this.retryError.set(apiErrorMessage(error, "Couldn't try the tickets again. Try again."));
        this.isRetrying.set(false);
      },
    });
  }

  testPrint(printer: string): void {
    this.testing.set(printer);
    this.testMessage.set('');
    this.testError.set('');
    this.api.testPrint(printer).subscribe({
      next: (result) => {
        this.testMessage.set(result.Messages[0] ?? '');
        this.testing.set('');
        this.refresh();
      },
      error: (error) => {
        this.testError.set(apiErrorMessage(error, "Couldn't send the test ticket. Try again."));
        this.testing.set('');
        this.refresh();
      },
    });
  }

  private loadLog(): void {
    const date = this.logDate();
    this.api.getLog(date).subscribe({
      next: (entries) => {
        if (date !== this.logDate()) return; // another day was chosen meanwhile
        this.log.set(entries);
        this.logError.set('');
      },
      error: (error) => {
        if (date === this.logDate()) this.logError.set(apiErrorMessage(error, "Couldn't load the print log. Try again."));
      },
    });
  }
}
