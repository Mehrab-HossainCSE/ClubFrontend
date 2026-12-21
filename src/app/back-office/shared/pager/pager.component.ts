import { DecimalPipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';

/** Pages shown on each side of the current one. */
const AROUND = 2;

/** Page numbers for a long list: 1 … 5 6 [7] 8 9 … 42. A gap (null) always stands for two pages or more. */
export function pageNumbers(page: number, pageCount: number): (number | null)[] {
  const from = Math.max(2, page - AROUND);
  const to = Math.min(pageCount - 1, page + AROUND);
  const result: (number | null)[] = [1];
  if (from === 3) {
    result.push(2);
  } else if (from > 3) {
    result.push(null);
  }
  for (let n = from; n <= to; n++) {
    result.push(n);
  }
  if (to === pageCount - 2) {
    result.push(pageCount - 1);
  } else if (to < pageCount - 2) {
    result.push(null);
  }
  if (pageCount > 1) {
    result.push(pageCount);
  }
  return result;
}

/** Page numbers, rows per page and "Showing x–y of n" for a list that is read a page at a time. */
@Component({
  selector: 'app-pager',
  imports: [DecimalPipe],
  templateUrl: './pager.component.html',
  styleUrl: './pager.component.scss',
})
export class PagerComponent {
  readonly page = input.required<number>();
  readonly pageCount = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly totalRows = input.required<number>();
  readonly pageSizes = input<number[]>([25, 50, 100, 200]);
  /** Name of the list for screen readers, e.g. Sales Details Report. */
  readonly label = input.required<string>();
  readonly disabled = input(false);

  readonly pageChange = output<number>();
  readonly pageSizeChange = output<number>();

  /** A list shorter than the smallest page needs no pager. */
  readonly isNeeded = computed(() => this.totalRows() > Math.min(...this.pageSizes()));
  readonly numbers = computed(() => pageNumbers(this.page(), this.pageCount()));
  readonly firstRow = computed(() => (this.page() - 1) * this.pageSize() + 1);
  readonly lastRow = computed(() => Math.min(this.page() * this.pageSize(), this.totalRows()));

  go(page: number): void {
    if (!this.disabled() && page !== this.page() && page >= 1 && page <= this.pageCount()) {
      this.pageChange.emit(page);
    }
  }

  changeSize(event: Event): void {
    this.pageSizeChange.emit(Number((event.target as HTMLSelectElement).value));
  }
}
