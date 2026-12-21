import { Injectable, signal } from '@angular/core';
import { AppConfig } from '../../core/services/app-config';

/**
 * The counter ID of this device (desktop: counter.ini). Each device keeps its own in local storage;
 * until one is set, the default from web.settings.js is used.
 */
@Injectable({ providedIn: 'root' })
export class CounterSettingsService {
  private readonly storageKey = 'clubFoCounterId';
  private readonly counterIdSignal = signal(this.load());

  readonly counterId = this.counterIdSignal.asReadonly();

  /** An empty value goes back to the web.settings.js default. */
  setCounterId(value: string): void {
    const trimmed = value.trim();
    if (trimmed) {
      localStorage.setItem(this.storageKey, trimmed);
    } else {
      localStorage.removeItem(this.storageKey);
    }
    this.counterIdSignal.set(this.load());
  }

  private load(): string {
    return localStorage.getItem(this.storageKey) || AppConfig.counterId;
  }
}
