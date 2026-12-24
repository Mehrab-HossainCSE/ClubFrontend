import { ApplicationRef, Directive, ElementRef, computed, inject, input, linkedSignal, signal } from '@angular/core';

export interface GridSort {
  key: string;
  descending: boolean;
}

/**
 * Search, sort and pages for a list already loaded in the page. Put it on the card that holds the table:
 *   <section [appGrid]="areas()" [searchIn]="['Id', 'Name']" #grid="appGrid">
 * then loop over grid.pageRows(), mark each sortable header <th appSort="Name">, and put
 * <app-grid-pager label="Areas" /> under the table. grid.rows() is the whole list found, for counts.
 * A page with its own search passes its filtered list, leaves `searchIn` out, and names what it filters by in
 * `resetPageOn`, so a new search starts on page 1. Printing always gets every row.
 */
@Directive({
  selector: '[appGrid]',
  exportAs: 'appGrid',
  host: { '(window:beforeprint)': 'printAllRows(true)', '(window:afterprint)': 'printAllRows(false)' },
})
export class GridDirective<T extends object> {
  readonly source = input.required<readonly T[]>({ alias: 'appGrid' });
  /** The columns the search looks in. */
  readonly searchIn = input<readonly (keyof T & string)[]>([]);
  /** Values that start the list on page 1 again when one of them changes. */
  readonly resetPageOn = input<readonly unknown[]>([]);
  /** Rows per page until the user picks another number. */
  readonly startPageSize = input(25);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly app = inject(ApplicationRef);

  readonly query = signal('');
  /** Null keeps the order the API sent. */
  readonly sort = signal<GridSort | null>(null);

  readonly rows = computed<readonly T[]>(() => {
    const query = this.query().trim().toLowerCase();
    const keys = this.searchIn();
    const found = query && keys.length
      ? this.source().filter((row) => keys.some((key) => String(row[key] ?? '').toLowerCase().includes(query)))
      : this.source();
    const sort = this.sort();
    if (!sort) {
      return found;
    }
    const valueOf = (row: T) => (row as Record<string, unknown>)[sort.key];
    return [...found].sort((a, b) => compareValues(valueOf(a), valueOf(b), sort.descending));
  });

  readonly pageSize = linkedSignal(() => this.startPageSize());
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.rows().length / this.pageSize())));
  /** Back to 1 after a search, a sort or a change in `resetPageOn`; a saved or deleted row keeps the page. */
  private readonly wantedPage = linkedSignal<unknown[], number>({
    source: () => [this.query(), this.sort(), ...this.resetPageOn()],
    computation: () => 1,
  });
  /** Never past the last page, e.g. after its only row was deleted. */
  readonly page = computed(() => Math.min(this.wantedPage(), this.pageCount()));
  private readonly isPrinting = signal(false);
  /** Number of the first row on screen, for SL columns. */
  readonly firstRow = computed(() => (this.isPrinting() ? 1 : (this.page() - 1) * this.pageSize() + 1));

  /** The rows on screen. */
  readonly pageRows = computed<readonly T[]>(() => {
    if (this.isPrinting()) {
      return this.rows();
    }
    const start = this.firstRow() - 1;
    return this.rows().slice(start, start + this.pageSize());
  });

  goToPage(page: number): void {
    this.wantedPage.set(page);
    const host = this.host.nativeElement;
    host.querySelector('.table-scroll')?.scrollTo({ top: 0 }); // the rows scroll inside
    const report = host.closest('.report-body');
    report?.scrollBy({ top: Math.min(0, host.getBoundingClientRect().top - report.getBoundingClientRect().top) }); // back up to the table's first row
  }

  /** Keeps the first row on screen in view. */
  changePageSize(pageSize: number): void {
    const start = this.firstRow() - 1;
    this.pageSize.set(pageSize);
    this.goToPage(Math.floor(start / pageSize) + 1);
  }

  /** Opens the page that holds this row. */
  showRow(row: T): void {
    const index = this.rows().indexOf(row);
    if (index >= 0) {
      this.goToPage(Math.floor(index / this.pageSize()) + 1);
    }
  }

  /** The browser takes its picture right after `beforeprint`, so the rows must be on the page before this returns. */
  printAllRows(isPrinting: boolean): void {
    this.isPrinting.set(isPrinting);
    this.app.tick();
  }

  /** Ascending, then descending, then back to the original order. */
  toggleSort(key: string): void {
    const current = this.sort();
    if (current?.key !== key) {
      this.sort.set({ key, descending: false });
    } else {
      this.sort.set(current.descending ? null : { key, descending: true });
    }
  }
}

/** Empty values stay at the end in both directions. */
function compareValues(a: unknown, b: unknown, descending: boolean): number {
  const emptyA = a === null || a === undefined || a === '';
  const emptyB = b === null || b === undefined || b === '';
  if (emptyA || emptyB) {
    return emptyA === emptyB ? 0 : emptyA ? 1 : -1;
  }
  const order =
    typeof a === 'string' || typeof b === 'string'
      ? String(a).trim().localeCompare(String(b).trim(), undefined, { numeric: true, sensitivity: 'base' })
      : Number(a) - Number(b);
  return descending ? -order : order;
}
