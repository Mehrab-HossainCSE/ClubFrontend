import { Component, Injectable, inject, signal } from '@angular/core';
import { FoDialogComponent } from './fo-dialog.component';

interface ConfirmRequest {
  title: string;
  message: string;
  yesLabel: string;
  noLabel: string;
  danger: boolean;
  resolve: (answer: boolean) => void;
}

/** Yes/No questions of the desktop (MessageBox.YesNo), answered in one dialog hosted by the Front Office layout. */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly request = signal<ConfirmRequest | null>(null);

  ask(
    message: string,
    options: { title?: string; yesLabel?: string; noLabel?: string; danger?: boolean } = {}
  ): Promise<boolean> {
    this.request()?.resolve(false);
    return new Promise<boolean>((resolve) =>
      this.request.set({
        title: options.title ?? 'Please confirm',
        message,
        yesLabel: options.yesLabel ?? 'Yes',
        noLabel: options.noLabel ?? 'No',
        danger: options.danger ?? false,
        resolve,
      })
    );
  }

  answer(value: boolean): void {
    const request = this.request();
    this.request.set(null);
    request?.resolve(value);
  }
}

@Component({
  selector: 'app-fo-confirm-host',
  imports: [FoDialogComponent],
  template: `
    @let request = confirm.request();
    <app-fo-dialog [title]="request?.title ?? ''" [open]="!!request" size="sm" (closed)="confirm.answer(false)">
      <p class="mb-0 text-pre-line">{{ request?.message }}</p>
      <div dialogFooter>
        <button type="button" class="btn btn-outline-secondary" (click)="confirm.answer(false)">{{ request?.noLabel }}</button>
        <button
          type="button"
          class="btn"
          [class.btn-primary]="!request?.danger"
          [class.btn-danger]="request?.danger"
          (click)="confirm.answer(true)"
        >
          {{ request?.yesLabel }}
        </button>
      </div>
    </app-fo-dialog>
  `,
})
export class ConfirmHostComponent {
  readonly confirm = inject(ConfirmService);
}
