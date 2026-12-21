import { DOCUMENT } from '@angular/common';
import { Component, OnInit, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { OtherReportApiService, Reconciliation } from '../shared/other-report-api.service';
import { PagedReportComponent } from '../shared/paged-report/paged-report.component';
import { displayDate } from '../shared/report-format';

/**
 * Reports > Reconciliation comparison Report: legacy frmReconciliationComparisonController (R028). Legacy compares the
 * two latest reconciliations; they are chosen when the page opens, and others can be picked.
 */
@Component({
  selector: 'app-reconciliation-comparison-report',
  imports: [ReactiveFormsModule, PagedReportComponent],
  templateUrl: './reconciliation-comparison-report.component.html',
})
export class ReconciliationComparisonReportComponent implements OnInit {
  private readonly api = inject(OtherReportApiService);
  private readonly document = inject(DOCUMENT);
  private readonly view = viewChild.required(PagedReportComponent);

  readonly form = inject(FormBuilder).nonNullable.group({ LatestNo: [''], PreviousNo: [''] });

  /** Latest first. */
  readonly reconciliations = signal<Reconciliation[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** The same reconciliation is chosen twice. */
  isSame(): boolean {
    const { LatestNo, PreviousNo } = this.form.getRawValue();
    return LatestNo === PreviousNo;
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getReconciliations().subscribe({
      next: (list) => {
        this.reconciliations.set(list);
        this.form.setValue({ LatestNo: list[0]?.No ?? '', PreviousNo: list[1]?.No ?? '' });
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(
          apiErrorMessage(error, "Couldn't load the reconciliations. Try again.", 'Your account does not have access to this page.'),
        );
        this.isLoading.set(false);
      },
    });
  }

  label(item: Reconciliation): string {
    return `${item.No} (${item.Date ? `${displayDate(item.Date)}, ` : ''}${item.Items} ${item.Items === 1 ? 'item' : 'items'})`;
  }

  generate(): void {
    if (this.isSame()) {
      this.document.getElementById('reconciliation-previous')?.focus();
      return;
    }
    const { LatestNo, PreviousNo } = this.form.getRawValue();
    const text = (no: string) => {
      const item = this.reconciliations().find((r) => r.No === no);
      return item?.Date ? `${no}, ${displayDate(item.Date)}` : no;
    };
    this.view().generate(
      (paging) => this.api.getReconciliationComparison(LatestNo, PreviousNo, paging),
      [
        { label: 'Latest', value: text(LatestNo) },
        { label: 'Previous', value: text(PreviousNo) },
      ],
    );
  }
}
