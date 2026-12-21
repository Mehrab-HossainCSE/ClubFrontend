import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { PagedReportComponent } from '../shared/paged-report/paged-report.component';
import { ReportFilter } from '../shared/report.models';
import { RecipeReportApiService } from './recipe-report-api.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { RecipeSetupResponse } from '../shared/back-office.models';

const ALL = 'ALL';
const FORBIDDEN = 'Your account does not have access to this report.';

@Component({
  selector: 'app-recipe-report',
  imports: [PagedReportComponent],
  templateUrl: './recipe-report.component.html',
})
export class RecipeReportComponent implements OnInit {
  private readonly api = inject(RecipeReportApiService);
  private readonly view = viewChild.required(PagedReportComponent);

  readonly lookups = signal<RecipeSetupResponse | null>(null);
  readonly categoryId = signal(ALL);
  readonly itemId = signal(ALL);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  readonly items = computed(() => {
    const owners = this.lookups()?.Owners ?? [];
    return this.categoryId() === ALL ? owners : owners.filter((item) => item.CategoryId === this.categoryId());
  });

  ngOnInit(): void {
    this.loadLookups();
  }

  loadLookups(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getLookups().subscribe({
      next: (data) => {
        this.lookups.set(data);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load recipe report filters. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  onCategory(event: Event): void {
    this.categoryId.set((event.target as HTMLSelectElement).value || ALL);
    this.itemId.set(ALL);
  }

  onItem(event: Event): void {
    this.itemId.set((event.target as HTMLSelectElement).value || ALL);
  }

  generate(): void {
    const categoryId = this.categoryId();
    const itemId = this.itemId();
    const filters = this.describeFilters(categoryId, itemId);
    this.view().generate(
      (paging) => this.api.getReport({ CategoryId: categoryId, ItemId: itemId }, paging),
      filters,
    );
  }

  private describeFilters(categoryId: string, itemId: string): ReportFilter[] {
    const data = this.lookups();
    const category = data?.Categories.find((row) => row.Id === categoryId)?.Name ?? 'All';
    const item = data?.Owners.find((row) => row.Id === itemId)?.Name ?? 'All';
    return [
      { label: 'Category', value: categoryId === ALL ? 'All' : category },
      { label: 'Item', value: itemId === ALL ? 'All' : item },
    ];
  }
}
