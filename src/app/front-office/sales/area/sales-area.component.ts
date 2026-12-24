import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppConfig } from '../../../core/services/app-config';
import { CounterSettingsService } from '../../shared/counter-settings.service';
import { FoDialogComponent } from '../../shared/fo-dialog.component';
import { AreaDto, ServiceTypeDto } from '../../shared/front-office.models';
import { SalesStore } from '../sales.store';

/** The eight tile hues (sales-area.component.scss), taken in turn so neighbouring areas never share one. */
const AREA_COLOURS = ['teal', 'coral', 'indigo', 'amber', 'plum', 'leaf', 'rose', 'sky'] as const;
export type AreaColour = (typeof AREA_COLOURS)[number];
/** Service type buttons take the same hues in their own order (Dine In, Take Away, Party, …). */
const SERVICE_COLOURS: readonly AreaColour[] = ['teal', 'coral', 'plum', 'sky', 'amber', 'rose', 'leaf', 'indigo'];

/** Legacy frmAreaSelection: an area and a service type; the first service type is preselected. */
@Component({
  selector: 'app-sales-area',
  imports: [ReactiveFormsModule, FoDialogComponent],
  templateUrl: './sales-area.component.html',
  styleUrl: './sales-area.component.scss',
})
export class SalesAreaComponent {
  private readonly store = inject(SalesStore);
  private readonly counterSettings = inject(CounterSettingsService);
  private readonly fb = inject(FormBuilder);

  readonly areas = input.required<AreaDto[]>();
  readonly serviceTypes = input.required<ServiceTypeDto[]>();

  readonly serviceTypeId = linkedSignal<number | null>(() => this.store.state().serviceTypeId ?? this.serviceTypes()[0]?.Id ?? null);
  readonly errorMessage = signal('');

  readonly counterId = this.counterSettings.counterId;
  readonly defaultCounterId = AppConfig.counterId;
  readonly counterDialogOpen = signal(false);
  readonly counterSubmitted = signal(false);
  readonly counterForm = this.fb.nonNullable.group({
    counterId: ['', [Validators.required, Validators.maxLength(10)]],
  });

  /** Colour of an area tile, by its place in the list. Display only. */
  areaColour(index: number): AreaColour {
    return AREA_COLOURS[index % AREA_COLOURS.length];
  }

  /** Colour of a service type button, by its place in the list. Display only. */
  serviceColour(index: number): AreaColour {
    return SERVICE_COLOURS[index % SERVICE_COLOURS.length];
  }

  chooseArea(area: AreaDto): void {
    const serviceType = this.serviceTypes().find((s) => s.Id === this.serviceTypeId());
    if (!serviceType) {
      this.errorMessage.set('Select Service Type');
      return;
    }
    this.store.chooseArea(area.AreaId, area.AreaName, serviceType.Id, serviceType.ServiceName, serviceType.ServiceChargePercent);
  }

  selectServiceType(id: number): void {
    this.serviceTypeId.set(id);
    this.errorMessage.set('');
  }

  openCounterDialog(): void {
    this.counterForm.reset({ counterId: this.counterId() });
    this.counterSubmitted.set(false);
    this.counterDialogOpen.set(true);
  }

  counterHasError(): boolean {
    const control = this.counterForm.controls.counterId;
    return control.invalid && (control.touched || this.counterSubmitted());
  }

  saveCounter(): void {
    this.counterSubmitted.set(true);
    if (this.counterForm.invalid) {
      return;
    }
    this.counterSettings.setCounterId(this.counterForm.getRawValue().counterId);
    this.counterDialogOpen.set(false);
  }

  useDefaultCounter(): void {
    this.counterSettings.setCounterId('');
    this.counterDialogOpen.set(false);
  }
}
