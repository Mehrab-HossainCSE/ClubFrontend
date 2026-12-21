import { DecimalPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { SalesStore } from '../sales.store';

/** After Send KOT: the invoice and order numbers; the next order starts again at the area screen. */
@Component({
  selector: 'app-sales-done',
  imports: [DecimalPipe],
  templateUrl: './sales-done.component.html',
  styleUrl: './sales-done.component.scss',
})
export class SalesDoneComponent {
  readonly store = inject(SalesStore);
}
