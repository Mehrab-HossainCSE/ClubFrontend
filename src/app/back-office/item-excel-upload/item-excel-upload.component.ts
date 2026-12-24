import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { ItemSetupApiService } from '../shared/item-setup-api.service';
import { ItemExcelSheet, ItemExcelSheetKey } from '../shared/item-setup.models';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Same limit as the API (ItemExcelRules.MaxFileBytes). */
const MAX_FILE_BYTES = 5 * 1024 * 1024;

type RowFilter = 'all' | 'problems';

/**
 * Item Setup > Excel upload: legacy frmExcelDataUpload. One workbook with up to six sheets (Category, Kitchen,
 * OptionList, Addons, Item, ItemsOptions, legacy's names and columns). Choosing the file reads every sheet and checks
 * each row; nothing is saved. Each sheet then uploads on its own, all its rows or none, once per chosen file; after an
 * upload the file is read again, so sheets that refer to the new records (items to categories...) are checked again.
 */
@Component({
  selector: 'app-item-excel-upload',
  imports: [GridDirective, GridPagerComponent],
  templateUrl: './item-excel-upload.component.html',
})
export class ItemExcelUploadComponent {
  private readonly api = inject(ItemSetupApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  readonly isDownloading = signal(false);
  readonly isReading = signal(false);
  readonly file = signal<File | null>(null);
  readonly fileError = signal('');
  readonly sheets = signal<ItemExcelSheet[]>([]);

  /** Sheets uploaded from this file, with how many rows were saved. */
  readonly uploaded = signal<ReadonlyMap<ItemExcelSheetKey, number>>(new Map());
  readonly isUploading = signal<ItemExcelSheetKey | null>(null);
  readonly message = signal('');
  readonly error = signal('');

  readonly shownSheet = signal<ItemExcelSheetKey | null>(null);
  readonly filter = signal<RowFilter>('all');
  readonly current = computed(() => this.sheets().find((s) => s.Sheet === this.shownSheet()) ?? null);
  readonly shownRows = computed(() => {
    const sheet = this.current();
    if (!sheet) return [];
    return this.filter() === 'problems' ? sheet.Rows.filter((r) => r.Problem) : sheet.Rows;
  });

  downloadTemplate(): void {
    if (this.isDownloading()) {
      return;
    }
    this.isDownloading.set(true);
    this.clearStatus();
    this.api.downloadItemExcelTemplate().subscribe({
      next: (blob) => {
        this.isDownloading.set(false);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'ItemSetupUpload.xlsx';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: (error) => {
        this.isDownloading.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't download the format. Try again.", FORBIDDEN));
      },
    });
  }

  onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.clearStatus();
    this.fileError.set('');
    this.sheets.set([]);
    this.uploaded.set(new Map());
    this.file.set(null);
    if (!file) {
      return;
    }
    const extension = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.')).toLowerCase() : '';
    if (extension === '.xls') {
      this.fileError.set('Old .xls files can\'t be read. Open the file in Excel, save it as an Excel Workbook (.xlsx) and choose it again.');
      return;
    }
    if (extension !== '.xlsx') {
      this.fileError.set('Invalid file format. Choose an Excel workbook (.xlsx).');
      return;
    }
    if (file.size === 0) {
      this.fileError.set('The file is empty.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      this.fileError.set('The file can be at most 5 MB.');
      return;
    }
    this.file.set(file);
    this.read(true);
  }

  /** Reads the chosen file again (after an upload, so the other sheets are checked against the new records). */
  read(pickSheet: boolean): void {
    const file = this.file();
    if (!file) {
      return;
    }
    this.isReading.set(true);
    this.api.readItemExcel(file).subscribe({
      next: (result) => {
        this.isReading.set(false);
        const sheets = result.Data?.Sheets ?? [];
        this.sheets.set(sheets);
        if (pickSheet || !sheets.some((s) => s.Sheet === this.shownSheet() && s.Found)) {
          const first = sheets.find((s) => s.Found && this.problemCount(s) > 0) ?? sheets.find((s) => s.Found);
          this.shownSheet.set(first?.Sheet ?? null);
          this.filter.set(first && this.problemCount(first) > 0 ? 'problems' : 'all');
        }
      },
      error: (error) => {
        this.isReading.set(false);
        this.fileError.set(apiErrorMessage(error, "Couldn't read the file. Try again.", FORBIDDEN));
      },
    });
  }

  /** Clears the chosen file, to choose another (or the same one again). */
  chooseAgain(): void {
    const input = this.fileInput()?.nativeElement;
    if (input) {
      input.value = '';
    }
    this.file.set(null);
    this.fileError.set('');
    this.sheets.set([]);
    this.uploaded.set(new Map());
    this.shownSheet.set(null);
    this.clearStatus();
    input?.focus();
  }

  show(sheet: ItemExcelSheet): void {
    this.shownSheet.set(sheet.Sheet);
    this.filter.set(this.problemCount(sheet) > 0 && !this.uploaded().has(sheet.Sheet) ? 'problems' : 'all');
  }

  problemCount(sheet: ItemExcelSheet): number {
    return sheet.Rows.filter((r) => r.Problem).length;
  }

  canUpload(sheet: ItemExcelSheet): boolean {
    return (
      sheet.Found &&
      !sheet.Problem &&
      sheet.Rows.length > 0 &&
      this.problemCount(sheet) === 0 &&
      !this.uploaded().has(sheet.Sheet) &&
      !this.isUploading() &&
      !this.isReading()
    );
  }

  /** Why a sheet can't be uploaded now; empty when it can. */
  state(sheet: ItemExcelSheet): string {
    const saved = this.uploaded().get(sheet.Sheet);
    if (saved != null) return `Uploaded: ${this.rows(saved)} saved.`;
    if (!sheet.Found) return 'Not in the file.';
    if (sheet.Problem) return sheet.Problem;
    if (sheet.Rows.length === 0) return 'No rows under the header.';
    const problems = this.problemCount(sheet);
    if (problems > 0) return `${this.rows(sheet.Rows.length)}, ${problems} with problems.`;
    return `${this.rows(sheet.Rows.length)}, ready.`;
  }

  async upload(sheet: ItemExcelSheet): Promise<void> {
    const file = this.file();
    if (!file || !this.canUpload(sheet)) {
      return;
    }
    const yes = await this.confirm.ask(
      `Are you sure you want to add the ${this.rows(sheet.Rows.length)} of the ${sheet.SheetName} sheet to your system?`,
      { title: 'Upload confirmation', yesLabel: 'Upload', noLabel: 'Cancel' },
    );
    if (!yes) {
      return;
    }
    this.clearStatus();
    this.isUploading.set(sheet.Sheet);
    this.api.uploadItemExcelSheet(file, sheet.Sheet).subscribe({
      next: (result) => {
        this.isUploading.set(null);
        const next = new Map(this.uploaded());
        next.set(sheet.Sheet, result.Data?.RowsSaved ?? sheet.Rows.length);
        this.uploaded.set(next);
        this.message.set(result.Messages?.[0] ?? 'Data Saved Successfully');
        this.read(false);
      },
      error: (error) => {
        this.isUploading.set(null);
        this.error.set(apiErrorMessage(error, `Couldn't upload the ${sheet.SheetName} sheet. Try again.`, FORBIDDEN));
      },
    });
  }

  private rows(n: number): string {
    return n === 1 ? '1 row' : `${n} rows`;
  }

  private clearStatus(): void {
    this.message.set('');
    this.error.set('');
  }
}
