import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { PagedReportComponent } from '../shared/paged-report/paged-report.component';
import { isoDate } from '../shared/report-format';
import { ALL_ID, ReportFilter, StockReportLookups } from '../shared/report.models';
import { KitchenIssueReportApiService, KitchenIssueReportFilter } from './kitchen-issue-report-api.service';

const ALL_CHALLANS = 'ALL';
const FORBIDDEN = 'Your account does not have access to this report.';

function firstOfMonth(): string {
  const today = new Date();
  return isoDate(new Date(today.getFullYear(), today.getMonth(), 1));
}

function today(): string {
  return isoDate(new Date());
}

function periodValidator(group: AbstractControl): ValidationErrors | null {
  const from = group.get('FromDate')?.value as string;
  const to = group.get('ToDate')?.value as string;
  return from && to && from > to ? { period: true } : null;
}

@Component({
  selector: 'app-kitchen-issue-report',
  imports: [ReactiveFormsModule, PagedReportComponent],
  templateUrl: './kitchen-issue-report.component.html',
})
export class KitchenIssueReportComponent implements OnInit {
  private readonly api = inject(KitchenIssueReportApiService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly view = viewChild.required(PagedReportComponent);

  readonly ALL = ALL_ID;
  readonly form = this.fb.nonNullable.group(
    {
      FromDate: [firstOfMonth(), Validators.required],
      ToDate: [today(), Validators.required],
      KitchenId: [ALL_ID],
      GroupId: [ALL_ID],
      RawMaterialId: [ALL_ID],
      ChallanNo: [ALL_CHALLANS],
    },
    { validators: periodValidator },
  );
  readonly lookups = signal<StockReportLookups | null>(null);
  readonly challans = signal<string[]>([]);
  readonly isLoadingLookups = signal(true);
  readonly isLoadingChallans = signal(false);
  readonly loadError = signal('');
  readonly challanError = signal('');
  readonly groupId = toSignal(this.form.controls.GroupId.valueChanges, { initialValue: ALL_ID });
  readonly materials = computed(() => {
    const groupId = this.groupId();
    return groupId === ALL_ID ? [] : (this.lookups()?.Materials ?? []).filter((material) => material.GroupId === groupId);
  });

  ngOnInit(): void {
    if (this.form.controls.GroupId.value === ALL_ID) {
      this.form.controls.RawMaterialId.disable();
    }
    this.form.controls.GroupId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((groupId) => {
      this.form.controls.RawMaterialId.setValue(ALL_ID);
      if (groupId === ALL_ID) {
        this.form.controls.RawMaterialId.disable();
      } else {
        this.form.controls.RawMaterialId.enable();
      }
    });
    this.loadLookups();
  }

  loadLookups(): void {
    this.isLoadingLookups.set(true);
    this.loadError.set('');
    this.api.getLookups().subscribe({
      next: (data) => {
        this.lookups.set(data);
        this.isLoadingLookups.set(false);
        this.loadChallans();
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load Kitchen Issue Report filters. Try again.", FORBIDDEN));
        this.isLoadingLookups.set(false);
      },
    });
  }

  loadChallans(): void {
    const { FromDate, ToDate, KitchenId } = this.form.getRawValue();
    if (!FromDate || !ToDate || FromDate > ToDate) {
      this.challans.set([]);
      this.challanError.set('Choose a valid date range before loading challans.');
      return;
    }
    this.isLoadingChallans.set(true);
    this.challanError.set('');
    this.api.getChallans({ FromDate, ToDate, KitchenId }).subscribe({
      next: (result) => {
        this.isLoadingChallans.set(false);
        if (!result.Succeeded || !result.Data) {
          this.challanError.set(result.Messages?.[0] ?? "Couldn't load challans. Try again.");
          return;
        }
        this.challans.set(result.Data);
        if (!result.Data.includes(this.form.controls.ChallanNo.value)) {
          this.form.controls.ChallanNo.setValue(ALL_CHALLANS);
        }
      },
      error: (error) => {
        this.challanError.set(apiErrorMessage(error, "Couldn't load challans. Try again.", FORBIDDEN));
        this.isLoadingChallans.set(false);
      },
    });
  }

  generate(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const filter: KitchenIssueReportFilter = {
      ...value,
      RawMaterialId: value.GroupId === ALL_ID ? ALL_ID : value.RawMaterialId,
    };
    const lookup = this.lookups();
    const filters: ReportFilter[] = [
      { label: 'Date', value: `${value.FromDate} to ${value.ToDate}` },
      { label: 'Kitchen', value: lookup?.Kitchens.find((option) => option.Id === value.KitchenId)?.Name ?? 'All' },
      { label: 'Material group', value: lookup?.Groups.find((option) => option.Id === value.GroupId)?.Name ?? 'All' },
      { label: 'Raw material', value: lookup?.Materials.find((option) => option.Id === value.RawMaterialId)?.Name ?? 'All' },
      { label: 'Challan', value: value.ChallanNo === ALL_CHALLANS ? 'All' : value.ChallanNo },
    ];
    this.view().generate(
      (paging) => this.api.getReport(filter, paging),
      filters,
    );
  }

  dateError(control: 'FromDate' | 'ToDate'): string {
    const field = this.form.controls[control];
    if (field.hasError('required') && field.touched) return 'Choose a date.';
    if (control === 'FromDate' && this.form.hasError('period') && field.touched) return 'Start date must not be after end date.';
    if (control === 'ToDate' && this.form.hasError('period') && field.touched) return 'End date must not be before start date.';
    return '';
  }
}
