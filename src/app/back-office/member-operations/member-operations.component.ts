import { Component, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AppConfig } from '../../core/services/app-config';

@Component({
  selector: 'app-member-operations',
  standalone: true,
  imports: [FormsModule, DatePipe, DecimalPipe],
  template: `
    <div class="mb-4"><h1 class="h3 mb-0">{{ title }}</h1></div>
    @if (operation === 'reprint') {
      <section class="club-card p-4">
        <form class="row g-3 align-items-end" (ngSubmit)="search()" novalidate>
          <div class="col-sm-6 col-xl-2">
            <label for="reprint-kind" class="form-label">Transaction</label>
            <select id="reprint-kind" name="kind" class="form-select" [(ngModel)]="kind"><option value="topup">Topup</option><option value="refund">Refund</option></select>
          </div>
          <div class="col-sm-6 col-xl-4">
            <label for="reprint-card" class="form-label">Member card / membership no.</label>
            <input id="reprint-card" name="card" class="form-control" [(ngModel)]="card" maxlength="50" autocomplete="off" />
          </div>
          <div class="col-sm-6 col-xl">
            <label for="reprint-from" class="form-label">Date from</label>
            <input id="reprint-from" name="from" class="form-control" type="date" [(ngModel)]="from" />
          </div>
          <div class="col-sm-6 col-xl">
            <label for="reprint-to" class="form-label">Date to</label>
            <input id="reprint-to" name="to" class="form-control" type="date" [(ngModel)]="to" />
          </div>
          <div class="col-12 col-xl-auto">
            <button type="submit" class="btn btn-primary px-4 w-100">Find</button>
          </div>
        </form>
        @if (error) { <div class="alert alert-danger mt-3 mb-0">{{ error }}</div> }
        @if (searched) { <div class="alert alert-info mt-3 mb-0">{{ resultMessage }}</div> }
      </section>
    } @else if (operation === 'setup') {
      <section class="club-card p-4" style="max-width:760px"><p>Configure the recurring contribution values for each member. Adult and child counts are whole numbers; the contribution amount must be zero or greater.</p>
        <label class="form-label">Search member</label><input class="form-control mb-3" [(ngModel)]="query" maxlength="100" placeholder="Name, card or membership number" />
        <div class="alert alert-info mb-0">Member contribution setup records are served by the member contribution API. Search and editing will be available after the API is deployed.</div>
      </section>
    } @else if (operation === 'apply') {
      <section class="club-card p-4" style="max-width:760px"><p>Apply configured contributions once per member and month. Existing applications are locked to prevent duplicate ledger deductions.</p>
        <div class="row g-3"><div class="col-sm-6"><label class="form-label">Month</label><select class="form-select" [(ngModel)]="month">@for (m of months; track $index) { <option [ngValue]="$index + 1">{{ m }}</option> }</select></div>
        <div class="col-sm-6"><label class="form-label">Year</label><input class="form-control" type="number" [(ngModel)]="year" min="2000" max="2100" /></div></div>
        <div class="alert alert-info mt-3 mb-0">Contribution application is unavailable until the member contribution API is deployed.</div>
      </section>
    } @else if (operation === 'refund') {
      <section class="club-card p-4" style="max-width:760px"><p>Refunds credit the master member ledger and require the member PIN.</p>
        <div class="row g-3"><div class="col-md-6"><label class="form-label">Member card / membership no.</label><input class="form-control" [(ngModel)]="card" maxlength="50" /></div>
        <div class="col-md-6"><label class="form-label">Refund amount</label><input class="form-control" type="number" [(ngModel)]="amount" min="0.01" max="99999999" step="0.01" /></div>
        <div class="col-md-6"><label class="form-label">Member PIN</label><input class="form-control" type="password" [(ngModel)]="pin" minlength="4" maxlength="20" /></div>
        <div class="col-md-6"><label class="form-label">Notes</label><input class="form-control" [(ngModel)]="notes" maxlength="250" /></div></div>
        <button class="btn btn-primary mt-3" (click)="validateRefund()">Issue refund</button>
        @if (error) { <div class="alert alert-danger mt-3 mb-0">{{ error }}</div> } @if (notice) { <div class="alert alert-info mt-3 mb-0">{{ notice }}</div> }
      </section>
    } @else if (operation === 'closing') {
      <section class="club-card p-4" style="max-width:760px"><p>Review daily sales and member ledger totals before closing the business date.</p>
        <div class="row g-3"><div class="col-sm-5"><label class="form-label">Business date</label><input class="form-control" type="date" [(ngModel)]="postingDate" /></div><div class="col-sm-4 d-flex align-items-end"><button class="btn btn-primary w-100" (click)="validatePosting()">Load closing report</button></div></div>
        @if (error) { <div class="alert alert-danger mt-3 mb-0">{{ error }}</div> } @if (notice) { <div class="alert alert-info mt-3 mb-0">{{ notice }}</div> }
      </section>
    } @else if (operation === 'markup') {
      <section class="club-card p-4" style="max-width:900px"><p>Find an active member and mark selected unpaid invoices as member paid.</p>
        <div class="row g-3"><div class="col-md-7"><label class="form-label">Member card / membership no.</label><input class="form-control" [(ngModel)]="card" maxlength="50" /></div><div class="col-md-3 d-flex align-items-end"><button class="btn btn-outline-primary w-100" (click)="searchMarkup()">Find unpaid invoices</button></div></div>
        @if (error) { <div class="alert alert-danger mt-3 mb-0">{{ error }}</div> } @if (notice) { <div class="alert alert-info mt-3 mb-0">{{ notice }}</div> }
      </section>
    } @else {
      <section class="club-card p-4" style="max-width:850px"><p>Review unposted member and sales transactions, post the selected date range to QuickBooks, and close the business day.</p>
        <div class="row g-3"><div class="col-sm-4"><label class="form-label">Posting date</label><input class="form-control" type="date" [(ngModel)]="postingDate" /></div>
        <div class="col-sm-4"><label class="form-label">Posting system</label><select class="form-select" [(ngModel)]="system"><option>QuickBooks</option><option>SOROL</option></select></div>
        <div class="col-sm-4 d-flex align-items-end"><button class="btn btn-outline-primary w-100" (click)="validatePosting()">Review posting</button></div></div>
        @if (error) { <div class="alert alert-danger mt-3 mb-0">{{ error }}</div> }
        @if (notice) { <div class="alert alert-info mt-3 mb-0">{{ notice }}</div> }
      </section>
    }
  `,
})
export class MemberOperationsComponent {
  private readonly http = inject(HttpClient);
  operation = String(inject(ActivatedRoute).snapshot.data['operation'] ?? 'reprint');
  title = ({ reprint: 'Topup/Refund Reprint', setup: 'Member Contribution Setup', apply: 'Apply Contribution', posting: 'Quick Book Posting & Day Closing', refund: 'Member Refund', closing: 'Day Closing', markup: 'Invoice Markup' } as Record<string, string>)[this.operation] ?? 'Member Operations';
  kind = 'topup'; card = ''; from = ''; to = ''; query = ''; month = new Date().getMonth() + 1; year = new Date().getFullYear();
  postingDate = new Date().toISOString().slice(0, 10); system = 'QuickBooks'; error = ''; notice = ''; resultMessage = ''; searched = false;
  amount = 0; pin = ''; notes = '';
  months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  search(): void {
    this.error = ''; this.searched = false;
    if (this.from && this.to && this.from > this.to) { this.error = 'From date must be on or before the to date.'; return; }
    this.error = 'Transaction search and receipt rendering require the reprint API, which is not configured in this web project.';
  }
  validatePosting(): void {
    this.error = ''; this.notice = '';
    if (!this.postingDate || Number.isNaN(Date.parse(this.postingDate))) { this.error = 'Choose a valid posting date.'; return; }
    if (this.postingDate > new Date().toISOString().slice(0, 10)) { this.error = 'Posting date cannot be in the future.'; return; }
    this.notice = 'The posting preview and QuickBooks/SOROL connection must be configured before records can be posted or the day closed.';
  }
  validateRefund(): void {
    this.error = ''; this.notice = '';
    if (!this.card.trim()) { this.error = 'Enter a member card or membership number.'; return; }
    if (!Number.isFinite(this.amount) || this.amount <= 0 || this.amount > 99999999) { this.error = 'Enter a refund amount greater than 0 and within the allowed limit.'; return; }
    if (!/^\d{4,20}$/.test(this.pin)) { this.error = 'Enter a valid 4 to 20 digit member PIN.'; return; }
    this.http.post<{ message?: string }>(`${AppConfig.apiUrl}MemberRefund/Save`, {
      cardOrMembershipNo: this.card.trim(), amount: this.amount, pin: this.pin, notes: this.notes.trim(),
    }).subscribe({
      next: (result) => { this.notice = result.message ?? 'Refund recorded successfully.'; this.pin = ''; },
      error: (response) => { this.error = response.error?.message ?? response.error?.Message ?? 'Could not record the refund.'; },
    });
  }
  searchMarkup(): void {
    this.error = ''; this.notice = '';
    if (!this.card.trim()) { this.error = 'Enter a member card or membership number.'; return; }
    this.notice = 'Unpaid invoice lookup and markup require the invoice API, which is not yet available.';
  }
}
