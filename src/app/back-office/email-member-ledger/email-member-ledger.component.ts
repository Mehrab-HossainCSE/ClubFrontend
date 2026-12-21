import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { distinctUntilChanged, of, switchMap, tap } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { apiErrorMessage } from '../../core/services/api-error';
import { ConfirmService } from '../../front-office/shared/confirm.service';
import {
  MemberLedgerFilter,
  MemberLedgerLookups,
  MemberLedgerMember,
  MemberLedgerRecipient,
  MemberLedgerType,
  MemberStatementApiService,
} from '../shared/member-statement-api.service';
import { PagedReportComponent } from '../shared/paged-report/paged-report.component';
import { displayPeriod, isoDate } from '../shared/report-format';

const FORBIDDEN = 'Your account does not have access to this page.';

/** Members listed at once under the find box; type more to narrow it. */
const MEMBER_LIST_MAX = 100;

const SUBJECT_MAX = 200;
const BODY_MAX = 4000;

type Field = 'MemberId' | 'FromDate' | 'ToDate' | 'Subject' | 'Body';

const FIELD_IDS: Record<Field, string> = {
  MemberId: 'ledger-email-member',
  FromDate: 'ledger-email-from',
  ToDate: 'ledger-email-to',
  Subject: 'ledger-email-subject',
  Body: 'ledger-email-body',
};

/** Spaces only is empty too. */
function requiredText(control: AbstractControl): ValidationErrors | null {
  return String(control.value ?? '').trim() ? null : { required: true };
}

/**
 * Reports > Email Member Ledger: legacy frmMemberLedgerReportEmail (R023). Generate shows the report (legacy Preview);
 * Send e-mail mails the same report to the member as a PDF.
 */
@Component({
  selector: 'app-email-member-ledger',
  imports: [ReactiveFormsModule, PagedReportComponent],
  templateUrl: './email-member-ledger.component.html',
})
export class EmailMemberLedgerComponent implements OnInit {
  private readonly api = inject(MemberStatementApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly view = viewChild.required(PagedReportComponent);

  readonly types: { value: MemberLedgerType; label: string }[] = [
    { value: 'Summary', label: 'Summary' },
    { value: 'Details', label: 'Details' },
  ];
  readonly subjectMax = SUBJECT_MAX;
  readonly bodyMax = BODY_MAX;

  readonly form = inject(FormBuilder).nonNullable.group({
    Type: ['Summary' as MemberLedgerType],
    MemberSearch: [''],
    MemberId: ['', Validators.required],
    FromDate: [this.monthStart(), Validators.required],
    ToDate: [isoDate(), Validators.required],
    Subject: ['', [requiredText, Validators.maxLength(SUBJECT_MAX)]],
    Body: ['', [requiredText, Validators.maxLength(BODY_MAX)]],
  });
  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  /** Which button was pressed last: Generate checks the filters, Send e-mail also the subject and message. */
  readonly submitted = signal<'' | 'report' | 'mail'>('');

  // ---------- Members ----------
  readonly lookups = signal<MemberLedgerLookups | null>(null);
  readonly isLoading = signal(true);
  readonly loadError = signal('');

  /** Members that match the find box; the chosen member always stays in the list. */
  readonly memberMatches = computed(() => {
    const { MemberSearch, MemberId } = this.value();
    const members = this.lookups()?.Members ?? [];
    const text = (MemberSearch ?? '').trim().toLowerCase();
    const found = members.filter((m) => !text || [m.CusName, m.MembershipNo, m.CardNo].some((v) => v.toLowerCase().includes(text)));
    const shown = found.slice(0, MEMBER_LIST_MAX);
    const chosen = MemberId ? members.find((m) => m.PrvCusId === MemberId) : undefined;
    if (chosen && !shown.includes(chosen)) {
      shown.unshift(chosen);
    }
    return { shown, total: found.length };
  });

  // ---------- E-mail ----------
  readonly recipient = signal<MemberLedgerRecipient | null>(null);
  readonly isLoadingRecipient = signal(false);
  readonly isSending = signal(false);
  readonly mailMessage = signal('');
  readonly mailError = signal('');

  readonly recipientText = computed(() => {
    if (this.isLoadingRecipient()) {
      return 'Loading…';
    }
    const recipient = this.recipient();
    return recipient ? recipient.Email || recipient.Problem : 'Choose a member first.';
  });
  readonly canSend = computed(() => !!this.lookups()?.IsEmailReady && !this.isLoadingRecipient() && !this.recipient()?.Problem);

  ngOnInit(): void {
    this.load();
    this.form.controls.MemberId.valueChanges
      .pipe(
        distinctUntilChanged(),
        tap((id) => {
          this.recipient.set(null);
          this.mailMessage.set('');
          this.mailError.set('');
          this.isLoadingRecipient.set(!!id);
        }),
        switchMap((id) =>
          id
            ? this.api.getRecipient(id).pipe(
                catchError((error) => {
                  this.mailError.set(apiErrorMessage(error, "Couldn't load the member's e-mail address. Try again.", FORBIDDEN));
                  return of(null);
                }),
              )
            : of(null),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.isLoadingRecipient.set(false);
        this.recipient.set(result?.Data ?? null);
      });
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set('');
    this.api.getLookups().subscribe({
      next: (lookups) => {
        this.lookups.set(lookups);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.loadError.set(apiErrorMessage(error, "Couldn't load the members. Try again.", FORBIDDEN));
        this.isLoading.set(false);
      },
    });
  }

  memberLabel(member: MemberLedgerMember): string {
    const card = member.CardNo && member.CardNo !== member.MembershipNo ? `card ${member.CardNo}` : '';
    const numbers = [member.MembershipNo, card].filter(Boolean).join(', ');
    return member.CusName ? (numbers ? `${member.CusName} (${numbers})` : member.CusName) : numbers || member.PrvCusId;
  }

  /** Enter in the find box chooses the member with exactly that card or membership no (legacy ID/Card box). */
  findExact(event: Event): void {
    event.preventDefault();
    const text = this.form.controls.MemberSearch.value.trim().toLowerCase();
    const { shown, total } = this.memberMatches();
    const exact = (this.lookups()?.Members ?? []).filter((m) => text && (m.CardNo.toLowerCase() === text || m.MembershipNo.toLowerCase() === text));
    const member = exact.length === 1 ? exact[0] : total === 1 ? shown.find((m) => this.matches(m, text)) : undefined;
    if (member) {
      this.form.controls.MemberId.setValue(member.PrvCusId);
    }
  }

  fieldError(field: Field): string {
    const control = this.form.controls[field];
    const isMailField = field === 'Subject' || field === 'Body';
    if (!(control.touched || this.submitted() === 'mail' || (this.submitted() === 'report' && !isMailField))) {
      return '';
    }
    if (control.hasError('required')) {
      return {
        MemberId: 'Choose a member.',
        FromDate: 'Choose the start date.',
        ToDate: 'Choose the end date.',
        Subject: 'Enter the subject.',
        Body: 'Enter the message.',
      }[field];
    }
    if (control.hasError('maxlength')) {
      return `Enter at most ${field === 'Subject' ? SUBJECT_MAX : BODY_MAX} characters.`;
    }
    return field === 'ToDate' && this.isPeriodReversed() ? "End date can't be earlier than start date." : '';
  }

  generate(): void {
    this.submitted.set('report');
    if (this.focusInvalid(['MemberId', 'FromDate', 'ToDate'])) {
      return;
    }
    const filter = this.readFilter();
    this.view().generate((paging) => this.api.getLedger(filter, paging), [{ label: 'Period', value: displayPeriod(filter.FromDate, filter.ToDate) }]);
  }

  async send(): Promise<void> {
    this.submitted.set('mail');
    this.mailMessage.set('');
    this.mailError.set('');
    if (this.isSending() || !this.canSend() || this.focusInvalid(['MemberId', 'FromDate', 'ToDate', 'Subject', 'Body'])) {
      return;
    }
    const filter = this.readFilter();
    const { Subject, Body } = this.form.getRawValue();
    const report = filter.Type === 'Details' ? 'Member Sales Details Report' : 'Member Ledger Report';
    const yes = await this.confirm.ask(
      `The ${report} for ${displayPeriod(filter.FromDate, filter.ToDate)} will be sent to ${this.recipient()?.Email}.`,
      { title: 'Send e-mail', yesLabel: 'Send e-mail', noLabel: 'Cancel' },
    );
    if (!yes) {
      return;
    }
    this.isSending.set(true);
    this.api
      .sendLedger({ ...filter, Subject, Body })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.isSending.set(false);
          this.mailMessage.set(result.Messages?.[0] ?? 'Mail sent.');
        },
        error: (error) => {
          this.isSending.set(false);
          this.mailError.set(apiErrorMessage(error, "Couldn't send the e-mail. Try again.", FORBIDDEN));
        },
      });
  }

  // ---------- Private ----------

  private matches(member: MemberLedgerMember, text: string): boolean {
    return !!text && [member.CusName, member.MembershipNo, member.CardNo].some((v) => v.toLowerCase().includes(text));
  }

  private isPeriodReversed(): boolean {
    const { FromDate, ToDate } = this.form.getRawValue();
    return !!FromDate && !!ToDate && FromDate > ToDate;
  }

  /** Moves to the first field with a problem; true when there is one. */
  private focusInvalid(fields: Field[]): boolean {
    const first = fields.find((f) => this.form.controls[f].invalid || (f === 'ToDate' && this.isPeriodReversed()));
    if (first) {
      this.document.getElementById(FIELD_IDS[first])?.focus();
    }
    return !!first;
  }

  private readFilter(): MemberLedgerFilter {
    const { MemberId, FromDate, ToDate, Type } = this.form.getRawValue();
    return { MemberId, FromDate, ToDate, Type };
  }

  private monthStart(): string {
    const today = new Date();
    return isoDate(new Date(today.getFullYear(), today.getMonth(), 1));
  }
}
