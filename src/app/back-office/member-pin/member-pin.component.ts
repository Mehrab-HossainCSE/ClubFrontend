import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';

@Component({
  selector: 'app-member-pin',
  imports: [ReactiveFormsModule],
  templateUrl: './member-pin.component.html',
})
export class MemberPinComponent {
  private readonly api = inject(BackOfficeApiService);
  private readonly fb = inject(FormBuilder);
  readonly isSaving = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly form = this.fb.nonNullable.group({
    CardNo: ['', Validators.required],
    CurrentPin: ['', Validators.required],
    NewPin: ['', [Validators.required, Validators.minLength(4), Validators.maxLength(20)]],
  });

  save(): void {
    this.message.set('');
    this.error.set('');
    if (this.form.invalid) return;
    this.isSaving.set(true);
    this.api.changeMemberPin(this.form.getRawValue()).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.message.set(result.Messages?.[0] ?? 'PIN updated successfully.');
        this.form.reset({ CardNo: '', CurrentPin: '', NewPin: '' });
      },
      error: (error) => {
        this.isSaving.set(false);
        this.error.set(apiErrorMessage(error, "Couldn't change PIN.", 'Your account does not have access to this page.'));
      },
    });
  }
}
