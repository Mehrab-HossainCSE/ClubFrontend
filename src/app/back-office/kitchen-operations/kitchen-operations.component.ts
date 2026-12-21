import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import {
  KitchenLookup,
  KitchenRawMaterialLookup,
  PendingKitchenIssue,
  PendingKitchenIssueLine,
} from '../shared/back-office.models';

type Operation = 'issue' | 'receive' | 'return';

@Component({
  selector: 'app-kitchen-operations',
  imports: [ReactiveFormsModule, DecimalPipe],
  templateUrl: './kitchen-operations.component.html',
})
export class KitchenOperationsComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  readonly operation = (this.route.snapshot.data['operation'] ?? 'issue') as Operation;

  readonly kitchens = signal<KitchenLookup[]>([]);
  readonly rawMaterials = signal<KitchenRawMaterialLookup[]>([]);
  readonly pending = signal<PendingKitchenIssue[]>([]);
  readonly lines = signal<PendingKitchenIssueLine[]>([]);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  readonly stockForm = this.fb.nonNullable.group({
    KitchenId: [0],
    OperationDate: [new Date().toISOString().slice(0, 10)],
    Remarks: [''],
  });
  readonly receiveForm = this.fb.nonNullable.group({
    ChallanNo: [''],
    ReceivedDate: [new Date().toISOString().slice(0, 10)],
    Remarks: [''],
  });
  readonly rawMaterialId = signal(0);
  readonly qty = signal<number | null>(null);
  readonly selectedLines = signal<{ RawMaterialId: number; Name: string; UnitName: string; Qty: number }[]>([]);

  ngOnInit(): void {
    if (this.operation === 'issue') {
      this.api.getKitchenIssueData().subscribe({
        next: (data) => { this.kitchens.set(data.Kitchens ?? []); this.rawMaterials.set(data.RawMaterials ?? []); this.isLoading.set(false); },
        error: (error) => this.loadError(error),
      });
    } else if (this.operation === 'receive') {
      this.loadPending();
    } else {
      this.api.getKitchenReturnData().subscribe({
        next: (data) => { this.kitchens.set(data.Kitchens ?? []); this.rawMaterials.set(data.RawMaterials ?? []); this.isLoading.set(false); },
        error: (error) => this.loadError(error),
      });
    }
  }

  title(): string {
    return this.operation === 'issue' ? 'Issue To Kitchen'
      : this.operation === 'receive' ? 'Receive in Kitchen'
      : 'Return';
  }

  loadPending(): void {
    this.isLoading.set(true);
    this.api.getPendingKitchenIssues().subscribe({
      next: (rows) => { this.pending.set(rows ?? []); this.isLoading.set(false); },
      error: (error) => this.loadError(error),
    });
  }

  selectPending(challanNo: string): void {
    this.receiveForm.patchValue({ ChallanNo: challanNo });
    this.lines.set([]);
    this.api.getPendingKitchenIssueLines(challanNo).subscribe({
      next: (rows) => {
        this.lines.set((rows ?? []).map((row) => ({ ...row, ReceivedQty: row.IssueQty })));
      },
      error: (error) => this.error.set(apiErrorMessage(error, "Couldn't load challan lines.", 'Your account does not have access to this page.')),
    });
  }

  setReceivedQty(id: number, value: string): void {
    const qty = Number(value);
    this.lines.update((rows) => rows.map((row) => row.Id === id ? { ...row, ReceivedQty: qty } : row));
  }

  addLine(): void {
    const raw = this.rawMaterials().find((row) => row.Id === this.rawMaterialId());
    const quantity = this.qty();
    if (!raw || !quantity || quantity <= 0) return;
    this.selectedLines.update((rows) => {
      const existing = rows.find((row) => row.RawMaterialId === raw.Id);
      if (existing) return rows.map((row) => row.RawMaterialId === raw.Id ? { ...row, Qty: quantity } : row);
      return [...rows, { RawMaterialId: raw.Id, Name: raw.Name, UnitName: raw.UnitName, Qty: quantity }];
    });
  }

  removeLine(rawMaterialId: number): void {
    this.selectedLines.update((rows) => rows.filter((row) => row.RawMaterialId !== rawMaterialId));
  }

  postStockOperation(): void {
    const value = this.stockForm.getRawValue();
    if (!value.KitchenId || this.selectedLines().length === 0) return;
    this.isSaving.set(true);
    this.message.set('');
    this.error.set('');
    const lines = this.selectedLines().map((row) => ({ RawMaterialId: row.RawMaterialId, Qty: row.Qty }));
    if (this.operation === 'issue') {
      this.api.postKitchenIssue({ KitchenId: value.KitchenId, IssueDate: value.OperationDate,
        Remarks: value.Remarks, Lines: lines }).subscribe({ next: (result) => this.success(result.Messages?.[0] ?? 'Kitchen issue posted successfully.'), error: (error) => this.failure(error) });
    } else {
      this.api.postKitchenReturn({ KitchenId: value.KitchenId, ReturnDate: value.OperationDate,
        Remarks: value.Remarks, Lines: lines }).subscribe({ next: (result) => this.success(result.Messages?.[0] ?? 'Kitchen return posted successfully.'), error: (error) => this.failure(error) });
    }
  }

  receiveChallan(): void {
    const value = this.receiveForm.getRawValue();
    if (!value.ChallanNo || this.lines().length === 0) return;
    this.isSaving.set(true);
    this.message.set('');
    this.error.set('');
    this.api.postReceiveKitchenChallan({
      ChallanNo: value.ChallanNo,
      ReceivedDate: value.ReceivedDate,
      Remarks: value.Remarks,
      Lines: this.lines(),
    }).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.message.set(result.Messages?.[0] ?? 'Kitchen challan received successfully.');
        this.receiveForm.patchValue({ ChallanNo: '', Remarks: '' });
        this.lines.set([]);
        this.loadPending();
      },
      error: (error) => this.failure(error),
    });
  }

  private success(text: string): void {
    this.isSaving.set(false);
    this.message.set(text);
    this.selectedLines.set([]);
  }

  private failure(error: unknown): void {
    this.isSaving.set(false);
    this.error.set(apiErrorMessage(error, 'Could not complete the kitchen operation.', 'Your account does not have access to this page.'));
  }

  private loadError(error: unknown): void {
    this.isLoading.set(false);
    this.error.set(apiErrorMessage(error, 'Could not load kitchen operation data.', 'Your account does not have access to this page.'));
  }
}
