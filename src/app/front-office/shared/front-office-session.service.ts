import { Injectable, inject, signal } from '@angular/core';
import { Observable, finalize, shareReplay, tap } from 'rxjs';
import { AreaSelectionResponse } from './front-office.models';
import { FrontOfficeApiService } from './front-office-api.service';

/**
 * The signed-in waiter's area-screen data (areas, service types, reprint permission), shared by the
 * layout's menu and the Sales page. The layout reloads it each time Front Office is opened.
 */
@Injectable({ providedIn: 'root' })
export class FrontOfficeSessionService {
  private readonly api = inject(FrontOfficeApiService);
  private inFlight: Observable<AreaSelectionResponse> | null = null;

  readonly areaSelection = signal<AreaSelectionResponse | null>(null);

  /** One request at a time: callers that ask while it is loading share it. */
  load(): Observable<AreaSelectionResponse> {
    if (!this.inFlight) {
      this.inFlight = this.api.getAreaSelection().pipe(
        tap((data) => this.areaSelection.set(data)),
        finalize(() => (this.inFlight = null)),
        shareReplay(1)
      );
    }
    return this.inFlight;
  }

  clear(): void {
    this.areaSelection.set(null);
  }
}
