import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Observable, map } from 'rxjs';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { FormDrawerComponent } from '../shared/form-drawer/form-drawer.component';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridSortComponent } from '../shared/grid/grid-sort.component';
import { BackOfficeResult } from '../shared/back-office.models';
import { GlobalSetupApiService } from '../shared/global-setup-api.service';
import { TextSetupRow } from '../shared/global-setup.models';
import { requiredText } from '../shared/setup-validators';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** CookInstruction.Instruction and VoidReason.Reason are nvarchar(max); the API caps them at 500. */
const TEXT_MAX = 500;

/** Which list the page edits; set by the route's data.kind. */
export type TextSetupKind = 'comments' | 'voidReason';

interface TextPage {
  title: string;
  /** "comment" / "void reason", for headings and messages. */
  noun: string;
  plural: string;
  fieldLabel: string;
  placeholder: string;
  load: (api: GlobalSetupApiService) => Observable<{ rows: TextSetupRow[]; canDelete: boolean }>;
  save: (api: GlobalSetupApiService, id: number | null, text: string) => Observable<BackOfficeResult>;
  remove: (api: GlobalSetupApiService, id: number) => Observable<BackOfficeResult>;
}

const PAGES: Record<TextSetupKind, TextPage> = {
  comments: {
    title: 'Comments Setup',
    noun: 'comment',
    plural: 'Comments',
    fieldLabel: 'Comment',
    placeholder: 'e.g. More spicy',
    load: (api) =>
      api.getComments().pipe(map((d) => ({ rows: (d.Comments ?? []).map((c) => ({ Id: c.Id, Text: c.Instruction })), canDelete: !!d.CanDelete }))),
    save: (api, id, text) => api.saveComment(id, text),
    remove: (api, id) => api.deleteComment(id),
  },
  voidReason: {
    title: 'Void Reason',
    noun: 'void reason',
    plural: 'Void Reasons',
    fieldLabel: 'Reason',
    placeholder: 'e.g. Wrong item ordered',
    load: (api) =>
      api.getVoidReasons().pipe(map((d) => ({ rows: (d.Reasons ?? []).map((r) => ({ Id: r.Id, Text: r.Reason })), canDelete: !!d.CanDelete }))),
    save: (api, id, text) => api.saveVoidReason(id, text),
    remove: (api, id) => api.deleteVoidReason(id),
  },
};

/**
 * Comments Setup (legacy FrmCookingInstruction, the comments waiters add to an order line) and
 * Void Reason (legacy frmVoidReason, the reasons a bill is voided for): one text per row, edited from the list.
 * Delete shows only with delete permission, as legacy. Sales keep the text itself, so a delete changes no history.
 */
@Component({
  selector: 'app-text-setup',
  imports: [ReactiveFormsModule, FormDrawerComponent, GridDirective, GridSortComponent, GridPagerComponent],
  templateUrl: './text-setup.component.html',
})
export class TextSetupComponent implements OnInit {
  private readonly api = inject(GlobalSetupApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fb = inject(FormBuilder);
  private readonly textInput = viewChild<ElementRef<HTMLInputElement>>('textInput');

  readonly page: TextPage = PAGES[(inject(ActivatedRoute).snapshot.data['kind'] as TextSetupKind) ?? 'comments'];
  readonly textMax = TEXT_MAX;
  readonly rows = signal<TextSetupRow[]>([]);
  readonly canDelete = signal(false);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  readonly search = signal('');
  readonly visibleRows = computed(() => {
    const term = this.search().trim().toLowerCase();
    return term ? this.rows().filter((r) => r.Text.toLowerCase().includes(term)) : this.rows();
  });

  /** The row being edited; null while adding a new one. */
  readonly editing = signal<TextSetupRow | null>(null);
  readonly form = this.fb.nonNullable.group({
    Text: ['', [requiredText, Validators.maxLength(TEXT_MAX), (c: AbstractControl) => this.unique(c)]],
  });
  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly isDeleting = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.page.load(this.api).subscribe({
      next: (data) => {
        this.rows.set(data.rows);
        this.canDelete.set(data.canDelete);
        this.form.controls.Text.updateValueAndValidity();
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, `Couldn't load the ${this.page.noun}s. Try again.`, FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  edit(row: TextSetupRow): void {
    this.editing.set(row);
    this.form.reset({ Text: row.Text });
    this.clearStatus();
    this.textInput()?.nativeElement.focus();
  }

  cancelEdit(): void {
    this.resetToNew();
    this.clearStatus();
  }

  hasError(): boolean {
    const control = this.form.controls.Text;
    return control.invalid && (control.touched || this.submitted());
  }

  textMessage(): string {
    const control = this.form.controls.Text;
    if (control.hasError('required')) return `Enter the ${this.page.noun}.`;
    if (control.hasError('duplicate')) return `This ${this.page.noun} already exists.`;
    return `Use ${TEXT_MAX} characters or fewer.`;
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving() || this.isDeleting()) {
      this.textInput()?.nativeElement.focus();
      return;
    }
    this.isSaving.set(true);
    this.page.save(this.api, this.editing()?.Id ?? null, this.form.getRawValue().Text.trim()).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Saved Successfully');
        this.load();
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, `Couldn't save the ${this.page.noun}. Try again.`, FORBIDDEN));
      },
    });
  }

  async delete(): Promise<void> {
    const row = this.editing();
    if (!row || this.isDeleting() || this.isSaving()) {
      return;
    }
    const yes = await this.confirm.ask(`Are you sure you want to delete "${row.Text}"?`, {
      title: `Delete ${this.page.noun}`,
      yesLabel: 'Delete',
      noLabel: 'Keep',
      danger: true,
    });
    if (!yes) {
      return;
    }
    this.message.set('');
    this.error.set('');
    this.isDeleting.set(true);
    this.page.remove(this.api, row.Id).subscribe({
      next: (result) => {
        this.isDeleting.set(false);
        this.resetToNew();
        this.message.set(result.Messages?.[0] ?? 'Data Deleted Successfully');
        this.load();
      },
      error: (error) => {
        this.isDeleting.set(false);
        this.error.set(apiErrorMessage(error, `Couldn't delete the ${this.page.noun}. Try again.`, "You don't have permission to delete."));
      },
    });
  }

  /** Same as the API: trimmed, any case, other than the row being edited. */
  private unique(control: AbstractControl): ValidationErrors | null {
    const text = (control.value ?? '').trim().toLowerCase();
    if (!text || !this.rows) {
      return null;
    }
    const editingId = this.editing?.()?.Id;
    return this.rows().some((r) => r.Id !== editingId && r.Text.trim().toLowerCase() === text) ? { duplicate: true } : null;
  }

  private resetToNew(): void {
    this.editing.set(null);
    this.form.reset({ Text: '' });
    this.submitted.set(false);
  }

  private clearStatus(): void {
    this.submitted.set(false);
    this.message.set('');
    this.error.set('');
  }
}
