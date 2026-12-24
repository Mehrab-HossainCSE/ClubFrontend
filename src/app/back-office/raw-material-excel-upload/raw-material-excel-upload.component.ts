import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { ExcelStockRow, ExcelStockRowRequest, RawMaterialExcelInfo } from '../shared/back-office.models';
import { GridDirective } from '../shared/grid/grid.directive';
import { GridPagerComponent } from '../shared/grid/grid-pager.component';

const FORBIDDEN = 'Your account does not have access to this page.';
/** Same limit as the API (RawMaterialExcelRules.MaxFileBytes). */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const STORE_SHOP_ID = '9999';

type RowFilter = 'all' | 'qty' | 'problems';

/** Today as yyyyMMdd in local time, for the downloaded file's name. */
function stamp(): string {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Raw Material Setup > Excel Upload: legacy frmRawMaterialExcelDataUpload, for opening stock.
 * Download the format (every raw material, BAL_QTY 0), fill in the quantities, choose the file: the API reads and
 * checks each row, nothing is saved yet. "Warehouse upload" receives every row with a quantity into the store as one
 * receiving challan from the chosen supplier; "Kitchen upload" then issues the kitchen rows (ShopId = a kitchen's id)
 * from the store. Each upload runs once per chosen file, and the API checks every row again before it posts.
 */
@Component({
  selector: 'app-raw-material-excel-upload',
  imports: [FormsModule, DecimalPipe, GridDirective, GridPagerComponent],
  templateUrl: './raw-material-excel-upload.component.html',
})
export class RawMaterialExcelUploadComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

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
  /** Set once an upload of this file has gone through, so the same sheet is not posted twice. */
  readonly warehouseDone = signal(false);
  readonly kitchenDone = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  /** Rows the warehouse upload posts: every row with a quantity other than 0. */
  readonly warehouseRows = computed(() => this.rows().filter((r) => r.Qty !== 0));
  /** Rows the kitchen upload posts: rows with a quantity whose shop is not the store. */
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

  ngOnInit(): void {
    this.load();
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

  downloadTemplate(): void {
    if (this.isDownloading()) {
      return;
    }
    this.isDownloading.set(true);
    this.clearStatus();
    this.api.downloadRawMaterialExcelTemplate().subscribe({
      next: (blob) => {
        this.isDownloading.set(false);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `RawMaterialStockList${stamp()}.xlsx`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: (error) => {
        this.isDownloading.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't download the format. Try again.", FORBIDDEN));
      },
    });
  }

  /** Legacy's "Upload": read the chosen sheet into the grid. */
  onFileChosen(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.clearStatus();
    this.fileError.set('');
    this.rows.set([]);
    this.warehouseDone.set(false);
    this.kitchenDone.set(false);
    this.fileName.set(file?.name ?? '');
    if (!file) {
      return;
    }
    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (extension !== '.xlsx' && extension !== '.xls') {
      this.fileError.set('Please choose .xls or .xlsx file only.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      this.fileError.set('The file can be at most 5 MB.');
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

  /** Clear the chosen file, to choose another (or the same one again). */
  chooseAgain(): void {
    const input = this.fileInput()?.nativeElement;
    if (input) {
      input.value = '';
    }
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
    if (!this.canPostWarehouse()) {
      return;
    }
    const count = this.warehouseRows().length;
    const last = this.info()?.LastWarehouseUpload;
    const yes = await this.confirm.ask(
      `Receive ${count} ${count === 1 ? 'row' : 'rows'} into the store from "${this.supplierName()}"? This adds to the store's stock.` +
        (last ? ` An Excel upload was already received on ${last}.` : ''),
      { title: 'Warehouse upload', yesLabel: 'Upload', noLabel: 'Cancel' },
    );
    if (!yes) {
      return;
    }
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
    if (!this.canPostKitchen()) {
      return;
    }
    const count = this.kitchenRows().length;
    const last = this.info()?.LastKitchenUpload;
    const yes = await this.confirm.ask(
      `Issue ${count} ${count === 1 ? 'row' : 'rows'} from the store to the kitchens? This takes the quantities out of the store's stock.` +
        (last ? ` An Excel upload was already issued to the kitchens on ${last}.` : ''),
      { title: 'Kitchen upload', yesLabel: 'Upload', noLabel: 'Cancel' },
    );
    if (!yes) {
      return;
    }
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
}
