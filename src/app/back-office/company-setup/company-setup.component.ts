import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import { apiAssetUrl } from '../shared/api-asset-url';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { BackOfficeMenuService } from '../shared/back-office-menu.service';
import { MenuSyncItem, MenuSyncStatus } from '../shared/back-office.models';

const FORBIDDEN = 'Your account does not have access to this page.';

/** The API refuses larger logos (CompanyLogoStorage.MaxBytes). */
const LOGO_MAX_BYTES = 2 * 1024 * 1024;

/**
 * Company Setup: legacy FrmCompanyInformation (CompanyInfo; name and address required),
 * and the menu sync that copies the menus defined in code (BackOfficeMenus.cs) into FB_UserMenu,
 * so User Management can assign them.
 */
@Component({
  selector: 'app-company-setup',
  imports: [ReactiveFormsModule],
  templateUrl: './company-setup.component.html',
  styleUrl: './company-setup.component.scss',
})
export class CompanySetupComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly menuService = inject(BackOfficeMenuService);
  private readonly fb = inject(FormBuilder);
  private readonly confirm = inject(ConfirmService);

  // ---------- company information ----------
  readonly companyForm = this.fb.nonNullable.group({
    CompanyName: ['', [Validators.required, Validators.maxLength(80)]],
    CompanyAddress: ['', [Validators.required, Validators.maxLength(150)]],
    VATRegNo: ['', Validators.maxLength(50)],
    OwnerInfo: ['', Validators.maxLength(100)],
  });
  readonly isLoadingCompany = signal(true);
  readonly companyLoadError = signal('');
  readonly companySubmitted = signal(false);
  readonly isSavingCompany = signal(false);
  readonly companyMessage = signal('');
  readonly companyError = signal('');
  /** CompanyInfo.ImageUrl: a path on the API server. */
  readonly logoUrl = signal('');
  readonly logoPreview = computed(() => apiAssetUrl(this.logoUrl()));
  /** The saved path points at a file that is not on the server (any more). */
  readonly logoMissing = signal(false);
  readonly isUploadingLogo = signal(false);
  readonly isRemovingLogo = signal(false);
  readonly logoMessage = signal('');
  readonly logoError = signal('');

  // ---------- menu sync ----------
  readonly syncItems = signal<MenuSyncItem[] | null>(null);
  readonly isLoadingSync = signal(true);
  readonly syncLoadError = signal('');
  readonly isSyncing = signal(false);
  readonly syncMessage = signal('');
  readonly syncError = signal('');
  /** Menus that hold other menus (some menu names them as ParentId): they open no page. */
  readonly folderIds = computed(() => new Set((this.syncItems() ?? []).map((i) => i.ParentId).filter((id): id is number => id !== null)));
  readonly menuNames = computed(() => new Map((this.syncItems() ?? []).map((i) => [i.MenuId, i.MenuName])));
  readonly pendingCount = computed(() => (this.syncItems() ?? []).filter((i) => i.Status !== 'UpToDate').length);

  readonly statusLabels: Record<MenuSyncStatus, string> = {
    New: 'New',
    Changed: 'Changed',
    UpToDate: 'Up to date',
    Removed: 'Removed',
  };

  ngOnInit(): void {
    this.loadCompany();
    this.loadSync();
  }

  // ---------- company information ----------

  loadCompany(): void {
    this.isLoadingCompany.set(true);
    this.companyLoadError.set('');
    this.api.getCompany().subscribe({
      next: (company) => {
        this.companyForm.reset({
          CompanyName: company.CompanyName ?? '',
          CompanyAddress: company.CompanyAddress ?? '',
          VATRegNo: company.VATRegNo ?? '',
          OwnerInfo: company.OwnerInfo ?? '',
        });
        this.setLogo(company.ImageUrl ?? '');
        this.isLoadingCompany.set(false);
      },
      error: (error) => {
        this.companyLoadError.set(apiErrorMessage(error, "Couldn't load the company information. Try again.", FORBIDDEN));
        this.isLoadingCompany.set(false);
      },
    });
  }

  uploadLogo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // choosing the same file again uploads it again
    if (!file || this.isUploadingLogo() || this.isRemovingLogo()) {
      return;
    }
    this.logoMessage.set('');
    this.logoError.set('');
    if (!/\.(png|jpe?g)$/i.test(file.name) || !['image/png', 'image/jpeg'].includes(file.type)) {
      this.logoError.set('Choose a PNG or JPG image.');
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      this.logoError.set('The logo can be at most 2 MB. Choose a smaller image.');
      return;
    }
    this.isUploadingLogo.set(true);
    this.api.uploadCompanyLogo(file).subscribe({
      next: (result) => {
        this.isUploadingLogo.set(false);
        this.setLogo(result.Data ?? '');
        this.logoMessage.set(result.Messages?.[0] ?? 'Logo saved.');
      },
      error: (error) => {
        this.isUploadingLogo.set(false);
        this.logoError.set(apiErrorMessage(error, "Couldn't upload the logo. Try again.", FORBIDDEN));
      },
    });
  }

  async removeLogo(): Promise<void> {
    if (!this.logoUrl() || this.isUploadingLogo() || this.isRemovingLogo()) {
      return;
    }
    const yes = await this.confirm.ask('Remove the company logo? Reports will print without it.', {
      title: 'Remove logo',
      yesLabel: 'Remove',
      noLabel: 'Keep',
      danger: true,
    });
    if (!yes) {
      return;
    }
    this.logoMessage.set('');
    this.logoError.set('');
    this.isRemovingLogo.set(true);
    this.api.removeCompanyLogo().subscribe({
      next: (result) => {
        this.isRemovingLogo.set(false);
        this.setLogo('');
        this.logoMessage.set(result.Messages?.[0] ?? 'Logo removed.');
      },
      error: (error) => {
        this.isRemovingLogo.set(false);
        this.logoError.set(apiErrorMessage(error, "Couldn't remove the logo. Try again.", FORBIDDEN));
      },
    });
  }

  private setLogo(path: string): void {
    this.logoUrl.set(path);
    this.logoMissing.set(false);
  }

  hasError(field: 'CompanyName' | 'CompanyAddress'): boolean {
    const control = this.companyForm.controls[field];
    return control.invalid && (control.touched || this.companySubmitted());
  }

  saveCompany(): void {
    this.companySubmitted.set(true);
    this.companyMessage.set('');
    this.companyError.set('');
    if (this.companyForm.invalid || this.isSavingCompany()) {
      return;
    }
    const value = this.companyForm.getRawValue();
    this.isSavingCompany.set(true);
    this.api
      .saveCompany({
        CompanyName: value.CompanyName.trim(),
        CompanyAddress: value.CompanyAddress.trim(),
        VATRegNo: value.VATRegNo.trim(),
        OwnerInfo: value.OwnerInfo.trim(),
      })
      .subscribe({
        next: (result) => {
          this.isSavingCompany.set(false);
          this.companyMessage.set(result.Messages?.[0] ?? 'Saved Successfully...');
        },
        error: (error) => {
          this.isSavingCompany.set(false);
          this.companyError.set(apiErrorMessage(error, "Couldn't save the company information. Try again.", FORBIDDEN));
        },
      });
  }

  // ---------- menu sync ----------

  loadSync(): void {
    this.isLoadingSync.set(true);
    this.syncLoadError.set('');
    this.api.getMenuSync().subscribe({
      next: (result) => {
        this.syncItems.set(result.Data?.Items ?? []);
        this.isLoadingSync.set(false);
      },
      error: (error) => {
        this.syncLoadError.set(apiErrorMessage(error, "Couldn't load the menu list. Try again.", FORBIDDEN));
        this.isLoadingSync.set(false);
      },
    });
  }

  runSync(): void {
    if (this.isSyncing()) {
      return;
    }
    this.syncMessage.set('');
    this.syncError.set('');
    this.isSyncing.set(true);
    this.api.runMenuSync().subscribe({
      next: (result) => {
        this.isSyncing.set(false);
        this.syncItems.set(result.Data?.Items ?? []);
        this.syncMessage.set(result.Messages?.[0] ?? 'Menu sync complete.');
        // A renamed or moved page shows in the sidebar at once.
        this.menuService.refresh();
      },
      error: (error) => {
        this.isSyncing.set(false);
        this.syncError.set(apiErrorMessage(error, "Couldn't sync the menus. Try again.", FORBIDDEN));
      },
    });
  }
}
