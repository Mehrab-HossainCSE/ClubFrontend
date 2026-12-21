import { Component, inject, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MemberStatementApiService } from '../shared/member-statement-api.service';
import { PagedReportComponent } from '../shared/paged-report/paged-report.component';

/** First year of the legacy list. */
const FIRST_YEAR = 2016;

/** Reports > Member Contribution Report: legacy frmMemberContributionReport (R022). */
@Component({
  selector: 'app-member-contribution-report',
  imports: [ReactiveFormsModule, PagedReportComponent],
  templateUrl: './member-contribution-report.component.html',
})
export class MemberContributionReportComponent {
  private readonly api = inject(MemberStatementApiService);
  private readonly today = new Date();
  private readonly view = viewChild.required(PagedReportComponent);

  readonly years = Array.from({ length: this.today.getFullYear() + 2 - FIRST_YEAR }, (_, i) => FIRST_YEAR + i);
  readonly months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  readonly form = inject(FormBuilder).nonNullable.group({
    Year: [this.today.getFullYear()],
    Month: [this.today.getMonth() + 1],
  });

  generate(): void {
    const filter = this.form.getRawValue();
    this.view().generate(
      (paging) => this.api.getContribution(filter, paging),
      [
        { label: 'Year', value: String(filter.Year) },
        { label: 'Month', value: this.months[filter.Month - 1] },
      ],
    );
  }
}
