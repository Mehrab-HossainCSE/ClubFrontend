import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FoDialogComponent } from '../../shared/fo-dialog.component';
import { KitchenDto } from '../../shared/front-office.models';
import { CartOpenItem } from '../sales.models';

type Field = 'name' | 'price' | 'cpu' | 'serviceChargePercent' | 'department';

/** Legacy frmOpenItem: name, price, CPU, service charge % and kitchen. No VAT or SD. */
@Component({
  selector: 'app-open-item-dialog',
  imports: [FoDialogComponent, ReactiveFormsModule],
  templateUrl: './open-item-dialog.component.html',
  styleUrl: './dialogs.scss',
})
export class OpenItemDialogComponent {
  private readonly fb = inject(FormBuilder);

  readonly open = input(false);
  readonly kitchens = input<KitchenDto[]>([]);
  readonly defaultServiceChargePercent = input(0);
  readonly done = output<CartOpenItem>();
  readonly closed = output<void>();

  readonly submitted = signal(false);
  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(200)]],
    price: [0, [Validators.required, Validators.min(0), Validators.max(9999999)]],
    cpu: [0, [Validators.required, Validators.min(0), Validators.max(9999999)]],
    serviceChargePercent: [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    department: [0, [Validators.min(1)]],
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        this.submitted.set(false);
        this.form.reset({ name: '', price: 0, cpu: 0, serviceChargePercent: this.defaultServiceChargePercent(), department: 0 });
      }
    });
  }

  hasError(field: Field): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.submitted());
  }

  save(): void {
    this.submitted.set(true);
    if (this.form.invalid) {
      return;
    }
    const v = this.form.getRawValue();
    this.done.emit({
      name: v.name.trim(),
      price: Number(v.price),
      cpu: Number(v.cpu),
      serviceChargePercent: Number(v.serviceChargePercent),
      department: Number(v.department),
    });
  }
}
