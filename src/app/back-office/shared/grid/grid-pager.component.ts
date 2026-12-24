import { Component, inject, input } from '@angular/core';
import { PagerComponent } from '../pager/pager.component';
import { GridDirective } from './grid.directive';

/** Page numbers under the table of the grid around it; hidden while the list fits on the smallest page. */
@Component({
  selector: 'app-grid-pager',
  imports: [PagerComponent],
  template: `
    <app-pager
      [label]="label()"
      [page]="grid.page()"
      [pageCount]="grid.pageCount()"
      [pageSize]="grid.pageSize()"
      [totalRows]="grid.rows().length"
      (pageChange)="grid.goToPage($event)"
      (pageSizeChange)="grid.changePageSize($event)"
    />
  `,
})
export class GridPagerComponent {
  /** Name of the list for screen readers, e.g. Areas. */
  readonly label = input.required<string>();
  readonly grid = inject<GridDirective<object>>(GridDirective);
}
