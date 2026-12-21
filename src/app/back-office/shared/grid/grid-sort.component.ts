import { Component, computed, inject, input } from '@angular/core';
import { GridDirective } from './grid.directive';

/** A column header that sorts the grid around it: <th scope="col" appSort="Name">Area name</th>. */
@Component({
  selector: 'th[appSort]',
  template: `
    <button type="button" class="bo-sort" (click)="grid.toggleSort(key())">
      <ng-content />
      <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
        <path class="bo-sort-up" d="M12 4l6 7H6z" />
        <path class="bo-sort-down" d="M12 20l-6-7h12z" />
      </svg>
    </button>
  `,
  host: { '[attr.aria-sort]': 'direction()' },
})
export class GridSortComponent {
  readonly key = input.required<string>({ alias: 'appSort' });
  readonly grid = inject<GridDirective<object>>(GridDirective);

  readonly direction = computed(() => {
    const sort = this.grid.sort();
    return sort?.key !== this.key() ? null : sort.descending ? 'descending' : 'ascending';
  });
}
