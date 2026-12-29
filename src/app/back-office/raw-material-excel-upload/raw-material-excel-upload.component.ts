import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import {
  ExcelRawMaterialRow,
  ExcelRawMaterialRowRequest,
  ExcelRecipeRow,
  ExcelRecipeRowRequest,
  ExcelStockRow,
  ExcelStockRowRequest,
  RawMaterialExcelInfo,
} from '../shared/back-office.models';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Same limit as the API (RawMaterialExcelRules.MaxFileBytes). */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const STORE_SHOP_ID = '9999';

type RowFilter = 'all' | 'qty' | 'problems';
type BulkFilter = 'all' | 'problems';
type Tab = 'stock' | 'rawmaterial' | 'itemrecipe' | 'optionrecipe';

/** Today as yyyyMMdd in local time, for the downloaded file's name. */
function stamp(): string {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

function extension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot).toLowerCase() : '';
}

function fileProblem(file: File): string {
  const ext = extension(file.name);
  if (ext !== '.xlsx' && ext !== '.xls') return 'Please choose .xls or .xlsx file only.';
  if (file.size > MAX_FILE_BYTES) return 'The file can be at most 5 MB.';
  return '';
}

function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Raw Material Setup > Excel Upload: legacy frmRawMaterialExcelDataUpload, four sheets on one page.
 *  * Opening Stock      → one receiving challan (Warehouse) and/or one kitchen issue (Kitchen).
 *  * Raw Material Info  → creates many raw materials at once (looks up GroupName/UnitName/ReceipeUnitName).
 *  * Item Recipe        → creates item recipes (looks up ItemName, RawMaterialName, UnitName).
 *  * Option Recipe      → creates option recipes (looks up OptionsName, RawMaterialName, UnitName).
 * Each sheet is read, every row is checked against the database, and the whole sheet is saved in one transaction.
 */
@Component({
  selector: 'app-raw-material-excel-upload',
  imports: [FormsModule, DecimalPipe, GridDirective, GridPagerComponent],
  templateUrl: './raw-material-excel-upload.component.html',
})
export class RawMaterialExcelUploadComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly stockFileInput = viewChild<ElementRef<HTMLInputElement>>('stockFile');
  private readonly rmFileInput = viewChild<ElementRef<HTMLInputElement>>('rmFile');
  private readonly irFileInput = viewChild<ElementRef<HTMLInputElement>>('irFile');
  private readonly orFileInput = viewChild<ElementRef<HTMLInputElement>>('orFile');

  readonly tab = signal<Tab>('stock');

  // ---------- Opening stock ----------
  readonly info = signal<RawMaterialExcelInfo | null>(null);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  readonly isDownloading = signal(false);
  readonly isReading = signal(false);
  readonly fileName = signal('');
  readonly fileError = signal('');
  readonly rows = signal<ExcelStockRow[]>([]);

  readonly supplierId = signal<number | null>(null);
  readonly supplierTouched = signal(false);
  readonly filter = signal<RowFilter>('qty');

  readonly isPosting = signal<'warehouse' | 'kitchen' | null>(null);
  readonly warehouseDone = signal(false);
  readonly kitchenDone = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  readonly warehouseRows = computed(() => this.rows().filter((r) => r.Qty !== 0));
  readonly kitchenRows = computed(() => this.rows().filter((r) => r.Qty !== 0 && r.ShopId.trim() !== STORE_SHOP_ID));
  readonly warehouseProblems = computed(() => this.warehouseRows().filter((r) => r.Problem).length);
  readonly kitchenProblems = computed(() => this.kitchenRows().filter((r) => r.Problem).length);
  readonly problemCount = computed(() => this.rows().filter((r) => r.Problem).length);

  readonly shown = computed(() => {
    const rows = this.rows();
    switch (this.filter()) {
      case 'qty':
        return rows.filter((r) => r.Qty !== 0 || r.Problem);
      case 'problems':
        return rows.filter((r) => r.Problem);
      default:
        return rows;
    }
  });

  // ---------- Raw Material Information (bulk create) ----------
  readonly rmIsDownloading = signal(false);
  readonly rmIsReading = signal(false);
  readonly rmFileName = signal('');
  readonly rmFileError = signal('');
  readonly rmRows = signal<ExcelRawMaterialRow[]>([]);
  readonly rmFilter = signal<BulkFilter>('all');
  readonly rmIsPosting = signal(false);
  readonly rmDone = signal(false);
  readonly rmMessage = signal('');
  readonly rmError = signal('');
  readonly rmProblems = computed(() => this.rmRows().filter((r) => r.Problem).length);
  readonly rmShown = computed(() =>
    this.rmFilter() === 'problems' ? this.rmRows().filter((r) => r.Problem) : this.rmRows(),
  );

  // ---------- Item Recipe (bulk) ----------
  readonly irIsDownloading = signal(false);
  readonly irIsReading = signal(false);
  readonly irFileName = signal('');
  readonly irFileError = signal('');
  readonly irRows = signal<ExcelRecipeRow[]>([]);
  readonly irFilter = signal<BulkFilter>('all');
  readonly irIsPosting = signal(false);
  readonly irDone = signal(false);
  readonly irMessage = signal('');
  readonly irError = signal('');
  readonly irProblems = computed(() => this.irRows().filter((r) => r.Problem).length);
  readonly irShown = computed(() =>
    this.irFilter() === 'problems' ? this.irRows().filter((r) => r.Problem) : this.irRows(),
  );

  // ---------- Option Recipe (bulk) ----------
  readonly orIsDownloading = signal(false);
  readonly orIsReading = signal(false);
  readonly orFileName = signal('');
  readonly orFileError = signal('');
  readonly orRows = signal<ExcelRecipeRow[]>([]);
  readonly orFilter = signal<BulkFilter>('all');
  readonly orIsPosting = signal(false);
  readonly orDone = signal(false);
  readonly orMessage = signal('');
  readonly orError = signal('');
  readonly orProblems = computed(() => this.orRows().filter((r) => r.Problem).length);
  readonly orShown = computed(() =>
    this.orFilter() === 'problems' ? this.orRows().filter((r) => r.Problem) : this.orRows(),
  );

  ngOnInit(): void {
    this.load();
  }

  setTab(tab: Tab): void {
    this.tab.set(tab);
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getRawMaterialExcelInfo().subscribe({
      next: (info) => {
        this.info.set(info);
        if (this.supplierId() != null && !info.Suppliers.some((s) => s.Id === this.supplierId())) {
          this.supplierId.set(null);
        }
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the page. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  // =============================================================
  //  Opening stock
  // =============================================================

  downloadTemplate(): void {
    if (this.isDownloading()) return;
    this.isDownloading.set(true);
    this.clearStatus();
    this.api.downloadRawMaterialExcelTemplate().subscribe({
      next: (blob) => {
        this.isDownloading.set(false);
        saveBlob(blob, `RawMaterialStockList${stamp()}.xlsx`);
      },
      error: (error) => {
        this.isDownloading.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't download the format. Try again.", FORBIDDEN));
      },
    });
  }

  onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.clearStatus();
    this.fileError.set('');
    this.rows.set([]);
    this.warehouseDone.set(false);
    this.kitchenDone.set(false);
    this.fileName.set(file?.name ?? '');
    if (!file) return;
    const problem = fileProblem(file);
    if (problem) {
      this.fileError.set(problem);
      return;
    }

    this.isReading.set(true);
    this.api.readRawMaterialExcel(file).subscribe({
      next: (result) => {
        this.isReading.set(false);
        this.rows.set(result.Data?.Rows ?? []);
        this.filter.set(this.problemCount() > 0 ? 'problems' : 'qty');
      },
      error: (error) => {
        this.isReading.set(false);
        this.fileError.set(apiErrorMessage(error, "Couldn't read the file. Try again.", FORBIDDEN));
      },
    });
  }

  chooseAgain(): void {
    const input = this.stockFileInput()?.nativeElement;
    if (input) input.value = '';
    this.fileName.set('');
    this.fileError.set('');
    this.rows.set([]);
    this.warehouseDone.set(false);
    this.kitchenDone.set(false);
    this.clearStatus();
    input?.focus();
  }

  supplierInvalid(): boolean {
    return this.supplierTouched() && this.supplierId() == null;
  }

  supplierName(): string {
    return this.info()?.Suppliers.find((s) => s.Id === this.supplierId())?.Name ?? '';
  }

  async postWarehouse(): Promise<void> {
    this.supplierTouched.set(true);
    const supplierId = this.supplierId();
    if (supplierId == null) {
      document.getElementById('excel-supplier')?.focus();
      return;
    }
    if (!this.canPostWarehouse()) return;
    const count = this.warehouseRows().length;
    const last = this.info()?.LastWarehouseUpload;
    const yes = await this.confirm.ask(
      `Receive ${count} ${count === 1 ? 'row' : 'rows'} into the store from "${this.supplierName()}"? This adds to the store's stock.` +
        (last ? ` An Excel upload was already received on ${last}.` : ''),
      { title: 'Warehouse upload', yesLabel: 'Upload', noLabel: 'Cancel' },
    );
    if (!yes) return;
    this.clearStatus();
    this.isPosting.set('warehouse');
    this.api.postRawMaterialExcelWarehouse(supplierId, this.requestRows(this.warehouseRows())).subscribe({
      next: (result) => {
        this.isPosting.set(null);
        this.warehouseDone.set(true);
        this.message.set(result.Messages?.[0] ?? 'Data Saved Successfully');
        this.load();
      },
      error: (error) => {
        this.isPosting.set(null);
        this.error.set(apiErrorMessage(error, "Couldn't upload to the warehouse. Try again.", FORBIDDEN));
      },
    });
  }

  async postKitchen(): Promise<void> {
    if (!this.canPostKitchen()) return;
    const count = this.kitchenRows().length;
    const last = this.info()?.LastKitchenUpload;
    const yes = await this.confirm.ask(
      `Issue ${count} ${count === 1 ? 'row' : 'rows'} from the store to the kitchens? This takes the quantities out of the store's stock.` +
        (last ? ` An Excel upload was already issued to the kitchens on ${last}.` : ''),
      { title: 'Kitchen upload', yesLabel: 'Upload', noLabel: 'Cancel' },
    );
    if (!yes) return;
    this.clearStatus();
    this.isPosting.set('kitchen');
    this.api.postRawMaterialExcelKitchen(this.requestRows(this.kitchenRows())).subscribe({
      next: (result) => {
        this.isPosting.set(null);
        this.kitchenDone.set(true);
        this.message.set(result.Messages?.[0] ?? 'Data Saved Successfully');
        this.load();
      },
      error: (error) => {
        this.isPosting.set(null);
        this.error.set(apiErrorMessage(error, "Couldn't upload to the kitchens. Try again.", FORBIDDEN));
      },
    });
  }

  canPostWarehouse(): boolean {
    return this.warehouseRows().length > 0 && this.warehouseProblems() === 0 && !this.warehouseDone() && !this.isPosting();
  }

  canPostKitchen(): boolean {
    return this.kitchenRows().length > 0 && this.kitchenProblems() === 0 && !this.kitchenDone() && !this.isPosting();
  }

  private requestRows(rows: ExcelStockRow[]): ExcelStockRowRequest[] {
    return rows.map((r) => ({
      RowNumber: r.RowNumber,
      ExpireDate: r.ExpireDate,
      ShopId: r.ShopId,
      RawMaterialId: r.RawMaterialId,
      Cpu: r.Cpu,
      Qty: r.Qty,
    }));
  }

  private clearStatus(): void {
    this.message.set('');
    this.error.set('');
  }

  // =============================================================
  //  Raw Material Information (bulk create)
  // =============================================================

  downloadRmTemplate(): void {
    if (this.rmIsDownloading()) return;
    this.rmIsDownloading.set(true);
    this.clearRmStatus();
    this.api.downloadRawMaterialBulkTemplate().subscribe({
      next: (blob) => {
        this.rmIsDownloading.set(false);
        saveBlob(blob, `RawMaterialList${stamp()}.xlsx`);
      },
      error: (error) => {
        this.rmIsDownloading.set(false);
        this.rmError.set(apiErrorMessage(error, "Couldn't download the format. Try again.", FORBIDDEN));
      },
    });
  }

  onRmFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.clearRmStatus();
    this.rmFileError.set('');
    this.rmRows.set([]);
    this.rmDone.set(false);
    this.rmFileName.set(file?.name ?? '');
    if (!file) return;
    const problem = fileProblem(file);
    if (problem) {
      this.rmFileError.set(problem);
      return;
    }

    this.rmIsReading.set(true);
    this.api.readRawMaterialBulk(file).subscribe({
      next: (result) => {
        this.rmIsReading.set(false);
        this.rmRows.set(result.Data?.Rows ?? []);
        this.rmFilter.set(this.rmProblems() > 0 ? 'problems' : 'all');
      },
      error: (error) => {
        this.rmIsReading.set(false);
        this.rmFileError.set(apiErrorMessage(error, "Couldn't read the file. Try again.", FORBIDDEN));
      },
    });
  }

  chooseRmAgain(): void {
    const input = this.rmFileInput()?.nativeElement;
    if (input) input.value = '';
    this.rmFileName.set('');
    this.rmFileError.set('');
    this.rmRows.set([]);
    this.rmDone.set(false);
    this.clearRmStatus();
    input?.focus();
  }

  canPostRm(): boolean {
    return this.rmRows().length > 0 && this.rmProblems() === 0 && !this.rmDone() && !this.rmIsPosting();
  }

  async postRm(): Promise<void> {
    if (!this.canPostRm()) return;
    const count = this.rmRows().length;
    const yes = await this.confirm.ask(
      `Create ${count} ${count === 1 ? 'raw material' : 'raw materials'} from this sheet?`,
      { title: 'Upload raw materials', yesLabel: 'Upload', noLabel: 'Cancel' },
    );
    if (!yes) return;
    this.clearRmStatus();
    this.rmIsPosting.set(true);
    const rows: ExcelRawMaterialRowRequest[] = this.rmRows().map((r) => ({
      RowNumber: r.RowNumber,
      Name: r.Name,
      GroupName: r.GroupName,
      UnitTypeName: r.UnitTypeName,
      Cpu: r.Cpu,
      RecipeUnitTypeName: r.RecipeUnitTypeName,
      ConversionRate: r.ConversionRate,
    }));
    this.api.postRawMaterialBulk(rows).subscribe({
      next: (result) => {
        this.rmIsPosting.set(false);
        this.rmDone.set(true);
        this.rmMessage.set(result.Messages?.[0] ?? 'Data Saved Successfully');
      },
      error: (error) => {
        this.rmIsPosting.set(false);
        this.rmError.set(apiErrorMessage(error, "Couldn't upload the raw materials. Try again.", FORBIDDEN));
      },
    });
  }

  private clearRmStatus(): void {
    this.rmMessage.set('');
    this.rmError.set('');
  }

  // =============================================================
  //  Item Recipe (bulk)
  // =============================================================

  downloadIrTemplate(): void {
    if (this.irIsDownloading()) return;
    this.irIsDownloading.set(true);
    this.clearIrStatus();
    this.api.downloadItemRecipeTemplate().subscribe({
      next: (blob) => {
        this.irIsDownloading.set(false);
        saveBlob(blob, `ItemRecipeList${stamp()}.xlsx`);
      },
      error: (error) => {
        this.irIsDownloading.set(false);
        this.irError.set(apiErrorMessage(error, "Couldn't download the format. Try again.", FORBIDDEN));
      },
    });
  }

  onIrFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.clearIrStatus();
    this.irFileError.set('');
    this.irRows.set([]);
    this.irDone.set(false);
    this.irFileName.set(file?.name ?? '');
    if (!file) return;
    const problem = fileProblem(file);
    if (problem) {
      this.irFileError.set(problem);
      return;
    }

    this.irIsReading.set(true);
    this.api.readItemRecipeBulk(file).subscribe({
      next: (result) => {
        this.irIsReading.set(false);
        this.irRows.set(result.Data?.Rows ?? []);
        this.irFilter.set(this.irProblems() > 0 ? 'problems' : 'all');
      },
      error: (error) => {
        this.irIsReading.set(false);
        this.irFileError.set(apiErrorMessage(error, "Couldn't read the file. Try again.", FORBIDDEN));
      },
    });
  }

  chooseIrAgain(): void {
    const input = this.irFileInput()?.nativeElement;
    if (input) input.value = '';
    this.irFileName.set('');
    this.irFileError.set('');
    this.irRows.set([]);
    this.irDone.set(false);
    this.clearIrStatus();
    input?.focus();
  }

  canPostIr(): boolean {
    return this.irRows().length > 0 && this.irProblems() === 0 && !this.irDone() && !this.irIsPosting();
  }

  irOwners = computed(() => new Set(this.irRows().map((r) => r.OwnerName.trim().toLowerCase())).size);

  async postIr(): Promise<void> {
    if (!this.canPostIr()) return;
    const count = this.irRows().length;
    const owners = this.irOwners();
    const yes = await this.confirm.ask(
      `Save ${count} ${count === 1 ? 'row' : 'rows'} across ${owners} ${owners === 1 ? 'item' : 'items'}? Each item's existing recipe is replaced.`,
      { title: 'Upload item recipes', yesLabel: 'Upload', noLabel: 'Cancel' },
    );
    if (!yes) return;
    this.clearIrStatus();
    this.irIsPosting.set(true);
    const rows: ExcelRecipeRowRequest[] = this.irRows().map((r) => ({
      RowNumber: r.RowNumber,
      OwnerName: r.OwnerName,
      RawMaterialName: r.RawMaterialName,
      RecipeQty: r.RecipeQty,
      UnitName: r.UnitName,
    }));
    this.api.postItemRecipeBulk(rows).subscribe({
      next: (result) => {
        this.irIsPosting.set(false);
        this.irDone.set(true);
        this.irMessage.set(result.Messages?.[0] ?? 'Data Saved Successfully');
      },
      error: (error) => {
        this.irIsPosting.set(false);
        this.irError.set(apiErrorMessage(error, "Couldn't upload the item recipes. Try again.", FORBIDDEN));
      },
    });
  }

  private clearIrStatus(): void {
    this.irMessage.set('');
    this.irError.set('');
  }

  // =============================================================
  //  Option Recipe (bulk)
  // =============================================================

  downloadOrTemplate(): void {
    if (this.orIsDownloading()) return;
    this.orIsDownloading.set(true);
    this.clearOrStatus();
    this.api.downloadOptionRecipeTemplate().subscribe({
      next: (blob) => {
        this.orIsDownloading.set(false);
        saveBlob(blob, `OptionRecipeList${stamp()}.xlsx`);
      },
      error: (error) => {
        this.orIsDownloading.set(false);
        this.orError.set(apiErrorMessage(error, "Couldn't download the format. Try again.", FORBIDDEN));
      },
    });
  }

  onOrFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.clearOrStatus();
    this.orFileError.set('');
    this.orRows.set([]);
    this.orDone.set(false);
    this.orFileName.set(file?.name ?? '');
    if (!file) return;
    const problem = fileProblem(file);
    if (problem) {
      this.orFileError.set(problem);
      return;
    }

    this.orIsReading.set(true);
    this.api.readOptionRecipeBulk(file).subscribe({
      next: (result) => {
        this.orIsReading.set(false);
        this.orRows.set(result.Data?.Rows ?? []);
        this.orFilter.set(this.orProblems() > 0 ? 'problems' : 'all');
      },
      error: (error) => {
        this.orIsReading.set(false);
        this.orFileError.set(apiErrorMessage(error, "Couldn't read the file. Try again.", FORBIDDEN));
      },
    });
  }

  chooseOrAgain(): void {
    const input = this.orFileInput()?.nativeElement;
    if (input) input.value = '';
    this.orFileName.set('');
    this.orFileError.set('');
    this.orRows.set([]);
    this.orDone.set(false);
    this.clearOrStatus();
    input?.focus();
  }

  canPostOr(): boolean {
    return this.orRows().length > 0 && this.orProblems() === 0 && !this.orDone() && !this.orIsPosting();
  }

  orOwners = computed(() => new Set(this.orRows().map((r) => r.OwnerName.trim().toLowerCase())).size);

  async postOr(): Promise<void> {
    if (!this.canPostOr()) return;
    const count = this.orRows().length;
    const owners = this.orOwners();
    const yes = await this.confirm.ask(
      `Save ${count} ${count === 1 ? 'row' : 'rows'} across ${owners} ${owners === 1 ? 'option' : 'options'}? Each option's existing recipe is replaced.`,
      { title: 'Upload option recipes', yesLabel: 'Upload', noLabel: 'Cancel' },
    );
    if (!yes) return;
    this.clearOrStatus();
    this.orIsPosting.set(true);
    const rows: ExcelRecipeRowRequest[] = this.orRows().map((r) => ({
      RowNumber: r.RowNumber,
      OwnerName: r.OwnerName,
      RawMaterialName: r.RawMaterialName,
      RecipeQty: r.RecipeQty,
      UnitName: r.UnitName,
    }));
    this.api.postOptionRecipeBulk(rows).subscribe({
      next: (result) => {
        this.orIsPosting.set(false);
        this.orDone.set(true);
        this.orMessage.set(result.Messages?.[0] ?? 'Data Saved Successfully');
      },
      error: (error) => {
        this.orIsPosting.set(false);
        this.orError.set(apiErrorMessage(error, "Couldn't upload the option recipes. Try again.", FORBIDDEN));
      },
    });
  }

  private clearOrStatus(): void {
    this.orMessage.set('');
    this.orError.set('');
  }
}
