import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { SalesReportChart } from '../shared/sales-report-api.service';

/** Bar chart of one measure (legacy "Graphical Report"). Every bar shows its value; the report's table has the same figures. */
@Component({
  selector: 'app-sales-report-chart',
  imports: [DecimalPipe],
  template: `
    <figure class="chart">
      <figcaption>{{ chart().Title }}</figcaption>
      <ul>
        @for (bar of bars(); track $index) {
          <li>
            <span class="bar-label">{{ bar.label }}</span>
            <span class="bar-track">
              <span class="bar" [style.flex-basis.%]="bar.percent" aria-hidden="true"></span>
              <span class="bar-value">{{ bar.value | number: digits() }}</span>
            </span>
          </li>
        }
      </ul>
    </figure>
  `,
  styleUrl: './sales-report-chart.component.scss',
})
export class SalesReportChartComponent {
  readonly chart = input.required<SalesReportChart>();

  readonly digits = computed(() => (this.chart().Kind === 'money' ? '1.2-2' : '1.0-3'));
  readonly bars = computed(() => {
    const points = this.chart().Points;
    const max = Math.max(0, ...points.map((p) => p.Value));
    return points.map((p) => ({ label: p.Label, value: p.Value, percent: max > 0 ? (Math.max(0, p.Value) / max) * 100 : 0 }));
  });
}
