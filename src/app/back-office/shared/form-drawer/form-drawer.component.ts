import { Component, ElementRef, OnDestroy, ViewEncapsulation, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { ConfirmService } from '../../../front-office/shared/confirm.service';

const TOAST_MS = 6000;

/**
 * The add/edit form of a setup page, in a panel at the side, so the grid has the whole page.
 * It opens when `editing` becomes set (Edit in the grid) or through openNew(), and closes when a success `message`
 * arrives (shown as a short notice) or editing ends. Errors stay in the form, so the panel stays open for them.
 * On the native <dialog>, like FoDialogComponent: focus is trapped and returned, and confirm questions open above it.
 * The page marks the heading `drawerTitle` and handles (cancelled) by resetting its form.
 */
@Component({
  selector: 'app-form-drawer',
  templateUrl: './form-drawer.component.html',
  styleUrl: './form-drawer.component.scss',
  // Not encapsulated, so the button row inside the page's form can stick to the bottom. Every class is bo-drawer-* or bo-toast-*.
  encapsulation: ViewEncapsulation.None,
})
export class FormDrawerComponent implements OnDestroy {
  private readonly confirm = inject(ConfirmService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** id of the heading that names the panel. */
  readonly titleId = input.required<string>();
  readonly editing = input(false, { transform: (value: unknown) => !!value });
  readonly message = input('');
  /** Saving or deleting: the panel can't be closed. */
  readonly busy = input(false);
  /** Asked about before unsaved typing is dropped. */
  readonly form = input<AbstractControl | null>(null);
  readonly size = input<'md' | 'lg'>('md');
  /** Closed without saving. */
  readonly cancelled = output<void>();

  readonly isOpen = signal(false);
  readonly toast = signal('');
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const editing = this.editing();
      untracked(() => (editing ? this.open() : this.isOpen.set(false)));
    });
    effect(() => {
      const message = this.message();
      if (message) {
        untracked(() => {
          this.isOpen.set(false);
          this.showToast(message);
        });
      }
    });
    effect(() => {
      const element = this.dialog().nativeElement;
      if (this.isOpen() && !element.open) {
        element.showModal();
        this.focusFirstField(element);
      } else if (!this.isOpen() && element.open) {
        element.close();
        // Closing blurs the field in focus, which would show its error when the panel opens again.
        untracked(this.form)?.markAsUntouched();
      }
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.toastTimer);
  }

  openNew(): void {
    this.open();
  }

  /** The Cancel button: closes at once. */
  cancel(): void {
    this.isOpen.set(false);
    this.cancelled.emit();
  }

  /** The close button, Esc and a click outside: asks first when something was typed. */
  async requestClose(): Promise<void> {
    if (this.busy()) {
      return;
    }
    if (this.form()?.dirty) {
      const discard = await this.confirm.ask('Close without saving your changes?', {
        title: 'Unsaved changes',
        yesLabel: 'Close without saving',
        noLabel: 'Keep editing',
      });
      if (!discard) {
        return;
      }
    }
    this.cancel();
  }

  onEscape(event: Event): void {
    // A file field inside the form sends its own bubbling "cancel" when its picker is dismissed.
    if (event.target === this.dialog().nativeElement) {
      event.preventDefault();
      this.requestClose();
    }
  }

  onBackdrop(event: Event): void {
    if (event.target === this.dialog().nativeElement) {
      this.requestClose();
    }
  }

  /** Closed by the browser while still open here. */
  onNativeClose(): void {
    if (this.isOpen()) {
      this.cancel();
    }
  }

  closeToast(): void {
    clearTimeout(this.toastTimer);
    this.toast.set('');
  }

  private open(): void {
    this.closeToast();
    this.isOpen.set(true);
  }

  private showToast(message: string): void {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(''), TOAST_MS);
  }

  private focusFirstField(element: HTMLElement): void {
    const fields = element.querySelectorAll<HTMLElement>('form :is(input, select, textarea):not(:disabled, [readonly], .btn-check)');
    [...fields].find((field) => field.offsetParent !== null)?.focus();
  }
}
