import { Component, OnInit, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { SoftwareConfiguration } from '../shared/back-office.models';

const FORBIDDEN = 'Your account does not have access to this page.';

/** SoftwareConfiguration column sizes. */
const CODE_MAX = 50;
const TITLE_MAX = 350;
/** The API's range for the display time (whole minutes). */
const DISPLAY_TIME_MAX = 999;

type CodeField = Exclude<keyof SoftwareConfiguration, 'NowServingDisplayTime' | 'AllowWithoutStockSale' | 'DisableHold' | 'HappyHourStart' | 'HappyHourEnd'>;

/** A QuickBooks account on the legacy form: its code id and title columns. */
interface AccountCode {
  label: string;
  code: CodeField;
  title: CodeField;
}

/** Seconds since midnight of HH:mm or HH:mm:ss; null when it is not such a time. */
function seconds(value: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(value ?? '');
  return m ? +m[1] * 3600 + +m[2] * 60 + +(m[3] ?? 0) : null;
}

/** The Front Office applies happy hour only when start <= now <= end on the same day. */
function happyHourOrder(group: AbstractControl): ValidationErrors | null {
  const start = seconds(group.get('HappyHourStart')?.value);
  const end = seconds(group.get('HappyHourEnd')?.value);
  return start !== null && end !== null && end < start ? { endBeforeStart: true } : null;
}

/**
 * Software Configuration: legacy FrmGlobalSetup (SoftwareConfiguration), the settings the form shows.
 * The API checks the same rules again.
 */
@Component({
  selector: 'app-software-configuration',
  imports: [ReactiveFormsModule],
  templateUrl: './software-configuration.component.html',
})
export class SoftwareConfigurationComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly fb = inject(FormBuilder);

  readonly codeMax = CODE_MAX;
  readonly titleMax = TITLE_MAX;

  /** In the legacy form's order. */
  readonly accounts: AccountCode[] = [
    { label: 'Cash', code: 'CashCodeId', title: 'CashCodeName' },
    { label: 'Credit card', code: 'CreditCardCodeId', title: 'CreditCardCodeName' },
    { label: 'Unearned revenue', code: 'UnEarnedRevenueCode', title: 'UnEarnedRevenueName' },
    { label: 'Sales', code: 'SalesCodeId', title: 'SalesCodeName' },
    { label: 'Cheque', code: 'CheuqeCodeId', title: 'CheuqeCodeName' },
    { label: 'Coupon', code: 'CouponCodeId', title: 'CouponCodeTitle' },
    { label: 'Contribution', code: 'ContributionCodeId', title: 'ContributionCodeName' },
    { label: 'Complementary', code: 'ComplementaryCode', title: 'ComplementaryTitle' },
    { label: 'Non rev. sales', code: 'NonRevSalesCode', title: 'NonRevSalesTitle' },
    { label: 'Service', code: 'ServiceCode', title: 'ServiceTitle' },
  ];

  readonly form = this.fb.nonNullable.group(
    {
      // Empty is allowed: the API saves it as 1, as legacy.
      NowServingDisplayTime: ['', [Validators.pattern(/^\d+$/), Validators.max(DISPLAY_TIME_MAX)]],
      AllowWithoutStockSale: [false],
      DisableHold: [false],
      HappyHourStart: ['', Validators.required],
      HappyHourEnd: ['', Validators.required],
      ...this.codeControls(),
    },
    { validators: happyHourOrder }
  );

  readonly isLoading = signal(true);
  readonly loadError = signal('');
  readonly submitted = signal(false);
  readonly isSaving = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getSoftwareConfiguration().subscribe({
      next: (c) => {
        const codes = Object.fromEntries(this.accounts.flatMap((a) => [[a.code, c[a.code] ?? ''], [a.title, c[a.title] ?? '']]));
        this.form.reset({
          NowServingDisplayTime: c.NowServingDisplayTime == null ? '' : String(c.NowServingDisplayTime),
          AllowWithoutStockSale: !!c.AllowWithoutStockSale,
          DisableHold: !!c.DisableHold,
          HappyHourStart: this.toInputTime(c.HappyHourStart),
          HappyHourEnd: this.toInputTime(c.HappyHourEnd),
          ...codes,
        });
        this.submitted.set(false);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the software configuration. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  hasError(field: string): boolean {
    const control = this.form.get(field);
    return !!control && control.invalid && (control.touched || this.submitted());
  }

  /** The end-before-start error, once either time has been touched or a save was tried. */
  orderError(): boolean {
    const touched = this.form.controls.HappyHourStart.touched || this.form.controls.HappyHourEnd.touched;
    return this.form.hasError('endBeforeStart') && (touched || this.submitted());
  }

  displayTimeMessage(): string {
    const control = this.form.controls.NowServingDisplayTime;
    return control.hasError('pattern')
      ? 'Enter a whole number of minutes.'
      : `Enter ${DISPLAY_TIME_MAX} minutes or fewer.`;
  }

  save(): void {
    this.submitted.set(true);
    this.message.set('');
    this.error.set('');
    if (this.form.invalid || this.isSaving()) {
      this.focusFirstError();
      return;
    }
    const v = this.form.getRawValue();
    const displayTime = v.NowServingDisplayTime.trim();
    const request = {
      ...v,
      NowServingDisplayTime: displayTime === '' ? null : Number(displayTime),
      ...Object.fromEntries(this.accounts.flatMap((a) => [[a.code, v[a.code].trim()], [a.title, v[a.title].trim()]])),
    } as SoftwareConfiguration;

    this.isSaving.set(true);
    this.api.saveSoftwareConfiguration(request).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.message.set(result.Messages?.[0] ?? 'Saved Successfully...');
        // An empty display time is saved as 1; show what was stored.
        if (displayTime === '') {
          this.form.controls.NowServingDisplayTime.setValue('1');
        }
        this.form.markAsPristine();
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't save the software configuration. Try again.", FORBIDDEN));
      },
    });
  }

  private codeControls(): Record<CodeField, [string, ReturnType<typeof Validators.maxLength>]> {
    const controls = {} as Record<CodeField, [string, ReturnType<typeof Validators.maxLength>]>;
    for (const a of this.accounts) {
      controls[a.code] = ['', Validators.maxLength(CODE_MAX)];
      controls[a.title] = ['', Validators.maxLength(TITLE_MAX)];
    }
    return controls;
  }

  /** The API sends HH:mm:ss; a whole minute shows as HH:mm so the time field has no seconds to step through. */
  private toInputTime(value: string): string {
    const s = seconds(value);
    if (s === null) {
      return '';
    }
    return s % 60 === 0 ? value.slice(0, 5) : value;
  }

  private focusFirstError(): void {
    // After the error messages render.
    setTimeout(() => (document.querySelector('app-software-configuration .is-invalid') as HTMLElement | null)?.focus());
  }
}
