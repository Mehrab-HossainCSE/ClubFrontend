import { Directive, computed, input, signal } from '@angular/core';

export interface GridSort {
  key: string;
  descending: boolean;
}

/**
 * Search and sort for a list already loaded in the page. Put it on the card that holds the table:
 *   <section [appGrid]="areas()" [searchIn]="['Id', 'Name']" #grid="appGrid">
 * then loop over grid.rows(), and mark each sortable header <th appSort="Name">.
 * A page with its own search passes its filtered list and leaves `searchIn` out.
 */
@Directive({ selector: '[appGrid]', exportAs: 'appGrid' })
export class GridDirective<T extends object> {
  readonly source = input.required<readonly T[]>({ alias: 'appGrid' });
  /** The columns the search looks in. */
  readonly searchIn = input<readonly (keyof T & string)[]>([]);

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
