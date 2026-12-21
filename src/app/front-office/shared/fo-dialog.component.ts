import { Component, ElementRef, ViewEncapsulation, effect, input, output, viewChild } from '@angular/core';

let nextId = 0;

/**
 * A modal dialog on the native <dialog> element: focus is trapped and returned by the browser, and Esc closes it.
 * The parent owns the state: bind [open] and set it false on (closed).
 * Put the action buttons in an element marked dialogFooter.
 */
@Component({
  selector: 'app-fo-dialog',
  template: `
    <dialog
      #dialog
      class="fo-dialog"
      [class]="'fo-dialog-' + size()"
      [attr.aria-labelledby]="titleId"
      (close)="onNativeClose()"
      (cancel)="onCancel($event)"
    >
      <div class="fo-dialog-header">
        <h2 class="h5 mb-0" [id]="titleId">{{ title() }}</h2>
        @if (closable()) {
          <button type="button" class="btn-close" aria-label="Close" (click)="closed.emit()"></button>
        }
      </div>
      <div class="fo-dialog-body">
        <ng-content />
      </div>
      <div class="fo-dialog-footer">
        <ng-content select="[dialogFooter]" />
      </div>
    </dialog>
  `,
  styleUrl: './fo-dialog.component.scss',
  // Not encapsulated, so the footer can lay out the buttons a page projects into it. Every class is fo-dialog-*.
  encapsulation: ViewEncapsulation.None,
})
export class FoDialogComponent {
  readonly title = input.required<string>();
  readonly open = input(false);
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  /** False while the dialog must be answered (Esc and the close button do nothing). */
  readonly closable = input(true);
  readonly closed = output<void>();

  readonly titleId = `fo-dialog-title-${++nextId}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const element = this.dialog().nativeElement;
      if (this.open() && !element.open) {
        element.showModal();
      } else if (!this.open() && element.open) {
        element.close();
      }
    });
  }

  /** Closed by the browser (Esc) while the parent still has it open. */
  onNativeClose(): void {
    if (this.open()) {
      this.closed.emit();
    }
  }

  onCancel(event: Event): void {
    if (!this.closable()) {
      event.preventDefault();
    }
  }
}
