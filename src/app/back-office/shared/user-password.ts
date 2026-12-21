import { AbstractControl, ValidationErrors } from '@angular/forms';

/** The legacy password boxes allow 15 characters (UserPasswordRules on the API). */
export const USER_PASSWORD_MAX = 15;

/**
 * A UsersSM password, kept exactly as typed: required (not only spaces), at most 15 characters, and printable
 * ASCII only, because the legacy hash reads it as ASCII. Error keys: required, maxlength, ascii.
 */
export function userPassword(control: AbstractControl): ValidationErrors | null {
  const value: string = control.value ?? '';
  if (value.trim() === '') return { required: true };
  if (value.length > USER_PASSWORD_MAX) return { maxlength: true };
  return /^[\x20-\x7E]*$/.test(value) ? null : { ascii: true };
}

export function userPasswordMessage(control: AbstractControl): string {
  if (control.hasError('required')) return 'Enter a password.';
  if (control.hasError('maxlength')) return `Use ${USER_PASSWORD_MAX} characters or fewer.`;
  return 'Use English letters, digits, spaces and symbols only.';
}
