import { AbstractControl, ValidationErrors } from '@angular/forms';

/** Required, and not only spaces (the API trims before it checks). Error key: required. */
export function requiredText(control: AbstractControl): ValidationErrors | null {
  return (control.value ?? '').toString().trim() === '' ? { required: true } : null;
}

/**
 * A percentage kept in a money column: empty, or 0 to 100 with at most 4 decimals.
 * Error keys: percentFormat (not such a number), percentMax (over 100).
 */
export function optionalPercent(control: AbstractControl): ValidationErrors | null {
  const value = (control.value ?? '').toString().trim();
  if (value === '') {
    return null;
  }
  if (!/^\d+(\.\d{1,4})?$/.test(value)) {
    return { percentFormat: true };
  }
  return Number(value) > 100 ? { percentMax: true } : null;
}

/** The message for optionalPercent's errors. */
export function percentMessage(control: AbstractControl): string {
  return control.hasError('percentMax') ? 'Enter 100 or less.' : 'Enter a number such as 2 or 2.5 (up to 4 decimals).';
}

/** The number to send for an optionalPercent field: null when empty (the API saves 0). */
export function percentValue(value: string): number | null {
  const text = (value ?? '').trim();
  return text === '' ? null : Number(text);
}

/** True when another row (not `exceptId`) has the same name, trimmed and in any case, as the API checks. */
export function nameTaken<T extends { Id: number; Name: string }>(rows: readonly T[], name: string, exceptId: number | undefined): boolean {
  const wanted = (name ?? '').trim().toLowerCase();
  return !!wanted && rows.some((r) => r.Id !== exceptId && r.Name.trim().toLowerCase() === wanted);
}
