import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfig } from '../../core/services/app-config';
import { FoDialogComponent } from '../../front-office/shared/fo-dialog.component';
import { CustomerDisplayApiService, CustomerDisplayData, CustomerDisplayOrder } from '../customer-display-api.service';

/** Legacy refreshed every 20 seconds. */
const REFRESH_MS = 20_000;
/** A long list turns its page this often (nobody scrolls a wall screen). */
const PAGE_MS = 10_000;
/** A newly ready order glows this long. */
const HIGHLIGHT_MS = 12_000;
/** The control bar and the cursor hide after this much pointer rest. */
const IDLE_MS = 3_000;
/** Below this width the list scrolls normally instead of paging (phones, tablets). */
const COMPACT_QUERY = '(max-width: 900px)';

interface StatusLegend {
  status: string;
  text: string;
  count: number;
}

/**
 * Customer Display: legacy frmCustomerDisplayNew. Today's open orders (received, being prepared, ready to serve) in
 * KOT order, refreshed every 20 seconds, with the ready orders also shown large on the side. A list longer than the
 * screen turns its pages by itself. When there are no orders the club's welcome screen is shown.
 */
@Component({
  selector: 'app-customer-display',
  imports: [DatePipe, FoDialogComponent],
  templateUrl: './customer-display.component.html',
  styleUrl: './customer-display.component.scss',
})
export class CustomerDisplayComponent implements OnInit, AfterViewInit {
  private readonly api = inject(CustomerDisplayApiService);
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  readonly clubName = AppConfig.clubName;
  readonly now = signal(new Date());

  readonly data = signal<CustomerDisplayData | null>(null);
  readonly isLoading = signal(true);
  /** The last read failed; the orders shown (if any) are from the last good read. */
  readonly offline = signal(false);
  /** Why the last read failed, in words for the screen. */
  readonly offlineText = signal('');
  readonly lastGoodAt = signal<Date | null>(null);
  /** KOTs that became ready since the previous read. */
  readonly freshReady = signal<ReadonlySet<string>>(new Set());

  readonly page = signal(0);
  readonly rowsPerPage = signal(8);
  readonly readyCapacity = signal(8);
  readonly isCompact = signal(window.matchMedia(COMPACT_QUERY).matches);

  readonly isIdle = signal(false);
  readonly isFullscreen = signal(!!document.fullscreenElement);
  readonly confirmClose = signal(false);

  private readonly listBody = viewChild<ElementRef<HTMLElement>>('listBody');
  private readonly readyBody = viewChild<ElementRef<HTMLElement>>('readyBody');

  readonly orders = computed(() => this.data()?.Orders ?? []);
  readonly ready = computed(() => this.orders().filter((o) => o.Status === 'COMPLETE'));

  readonly pageCount = computed(() =>
    this.isCompact() ? 1 : Math.max(1, Math.ceil(this.orders().length / Math.max(1, this.rowsPerPage())))
  );
  readonly pageRows = computed(() => {
    if (this.isCompact()) return this.orders();
    const size = Math.max(1, this.rowsPerPage());
    const page = Math.min(this.page(), this.pageCount() - 1);
    return this.orders().slice(page * size, page * size + size);
  });
  readonly pages = computed(() => Array.from({ length: this.pageCount() }, (_, i) => i));

  /** Ready tiles that fit; the last place says how many more there are. */
  readonly readyTiles = computed(() => {
    const all = this.ready();
    const fit = Math.max(1, this.readyCapacity());
    return this.isCompact() || all.length <= fit ? all : all.slice(0, fit - 1);
  });
  readonly readyHidden = computed(() => this.ready().length - this.readyTiles().length);

  readonly legend = computed<StatusLegend[]>(() => {
    const count = (status: string) => this.orders().filter((o) => o.Status === status).length;
    return [
      { status: 'NEW', text: 'Order Received', count: count('NEW') },
      { status: 'PROCESSING', text: 'Being Prepared', count: count('PROCESSING') },
      { status: 'COMPLETE', text: 'Ready to Serve', count: count('COMPLETE') },
    ];
  });

  private loading = false;
  private idleTimer?: ReturnType<typeof setTimeout>;
  private highlightTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    const clock = setInterval(() => this.now.set(new Date()), 1000);
    const refresh = setInterval(() => this.load(), REFRESH_MS);
    const pager = setInterval(() => this.turnPage(), PAGE_MS);

    const media = window.matchMedia(COMPACT_QUERY);
    const onMedia = (e: MediaQueryListEvent) => this.isCompact.set(e.matches);
    media.addEventListener('change', onMedia);

    const onFullscreen = () => this.isFullscreen.set(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFullscreen);

    this.destroyRef.onDestroy(() => {
      clearInterval(clock);
      clearInterval(refresh);
      clearInterval(pager);
      clearTimeout(this.idleTimer);
      clearTimeout(this.highlightTimer);
      media.removeEventListener('change', onMedia);
      document.removeEventListener('fullscreenchange', onFullscreen);
    });
  }

  ngOnInit(): void {
    this.load();
    this.wake();
  }

  ngAfterViewInit(): void {
    // Rows and tiles have a fixed height, so how many fit follows from the space they get.
    const observer = new ResizeObserver(() => this.measure());
    observer.observe(document.body);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  load(): void {
    if (this.loading) return;
    this.loading = true;
    this.api.getOrders().subscribe({
      next: (data) => {
        this.loading = false;
        this.markFreshReady(data);
        this.data.set(data);
        this.offline.set(false);
        this.lastGoodAt.set(new Date());
        this.isLoading.set(false);
        if (this.page() >= this.pageCount()) this.page.set(0);
        // The board may have just appeared: measure once it is drawn.
        setTimeout(() => this.measure());
      },
      error: (error: unknown) => {
        // A 401 signs the display out (auth interceptor); anything else keeps the last orders on screen.
        this.loading = false;
        this.offlineText.set(
          error instanceof HttpErrorResponse && error.status !== 0 ? "Couldn't load the orders." : "Can't reach the server."
        );
        this.offline.set(true);
        this.isLoading.set(false);
      },
    });
  }

  refreshNow(): void {
    this.load();
  }

  async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // The browser refused (e.g. not allowed in this frame); the screen works the same without it.
    }
  }

  askClose(): void {
    this.confirmClose.set(true);
  }

  close(): void {
    this.confirmClose.set(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    this.authService.logout();
  }

  isFresh(order: CustomerDisplayOrder): boolean {
    return this.freshReady().has(order.Kot);
  }

  statusClass(status: string): string {
    switch (status) {
      case 'NEW':
        return 'is-received';
      case 'PROCESSING':
        return 'is-preparing';
      case 'COMPLETE':
        return 'is-ready';
      default:
        return 'is-other';
    }
  }

  /** Any pointer or key activity shows the controls and cursor for a moment. */
  @HostListener('document:pointermove')
  @HostListener('document:pointerdown')
  wake(): void {
    this.isIdle.set(false);
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.isIdle.set(true), IDLE_MS);
  }

  @HostListener('document:keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    this.wake();
    if (this.confirmClose() || event.ctrlKey || event.altKey || event.metaKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, button')) return;
    if (event.key === 'f' || event.key === 'F') {
      event.preventDefault();
      this.toggleFullscreen();
    } else if (event.key === 'r' || event.key === 'R') {
      event.preventDefault();
      this.refreshNow();
    }
  }

  private turnPage(): void {
    const count = this.pageCount();
    this.page.set(count > 1 ? (this.page() + 1) % count : 0);
  }

  private markFreshReady(next: CustomerDisplayData): void {
    const previous = this.data();
    if (!previous) return; // Nothing is "new" on the first read.
    const wasReady = new Set(previous.Orders.filter((o) => o.Status === 'COMPLETE').map((o) => o.Kot));
    const fresh = next.Orders.filter((o) => o.Status === 'COMPLETE' && !wasReady.has(o.Kot)).map((o) => o.Kot);
    if (fresh.length === 0) return;
    this.freshReady.set(new Set([...this.freshReady(), ...fresh]));
    clearTimeout(this.highlightTimer);
    this.highlightTimer = setTimeout(() => this.freshReady.set(new Set()), HIGHLIGHT_MS);
  }

  private measure(): void {
    const list = this.listBody()?.nativeElement;
    if (list) {
      const rowHeight = this.probeHeight(list, 'cd-row-probe');
      if (rowHeight > 0) this.rowsPerPage.set(Math.max(1, Math.floor(list.clientHeight / rowHeight)));
    }
    const ready = this.readyBody()?.nativeElement;
    if (ready) {
      const tileHeight = this.probeHeight(ready, 'cd-tile-probe');
      const gap = parseFloat(getComputedStyle(ready).rowGap) || 0;
      const columns = getComputedStyle(ready).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
      if (tileHeight > 0) {
        const rows = Math.max(1, Math.floor((ready.clientHeight + gap) / (tileHeight + gap)));
        this.readyCapacity.set(rows * columns);
      }
    }
    if (this.page() >= this.pageCount()) this.page.set(0);
  }

  /** Height of an invisible element with the row's (or tile's) fixed height, placed in the same container. */
  private probeHeight(container: HTMLElement, className: string): number {
    const probe = container.querySelector<HTMLElement>('.' + className);
    return probe?.getBoundingClientRect().height ?? 0;
  }
}
