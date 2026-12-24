import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, ElementRef, HostListener, OnInit, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfig } from '../../core/services/app-config';
import { BackOfficeMenuService } from '../../back-office/shared/back-office-menu.service';
import { ConfirmHostComponent } from '../../front-office/shared/confirm.service';

/** One entry of the sidebar tree: a folder (has children) or a page (path; empty while the page is not built). */
export interface NavNode {
  id: number;
  label: string;
  path: string;
  children: NavNode[];
}

const EXPANDED_KEY = 'bo-nav-expanded';
const HIDDEN_KEY = 'bo-nav-hidden';
/** From this width up the sidebar sits beside the page; below it, it opens over the page. */
const WIDE_SCREEN = '(min-width: 992px)';

/** Icons of the top-level folders (BackOfficeMenus.cs, ParentId null), by name; any other folder gets FOLDER_ICON. */
const FOLDER_ICONS: Record<string, string> = {
  setup: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  member: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  operation: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  reports: 'M3 3v18h18M8 17v-5M13 17V8M18 17v-8',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M2 12h3M19 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12',
  kitchen: 'M3 2v7a3 3 0 0 0 3 3v10M9 2v7a3 3 0 0 1-3 3M6 2v5M18 22V2c-2.5 1-4 4-4 8h4',
};
const FOLDER_ICON = 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z';

/** A piece of a menu name; `hit` marks the part that matches the search. */
export interface LabelPart {
  text: string;
  hit: boolean;
}

@Component({
  selector: 'app-back-office-layout',
  // ConfirmHostComponent: answers ConfirmService questions (e.g. delete confirmations) on Back Office pages too.
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgTemplateOutlet, ConfirmHostComponent],
  templateUrl: './back-office-layout.component.html',
  styleUrl: './back-office-layout.component.scss',
})
export class BackOfficeLayoutComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly menuService = inject(BackOfficeMenuService);

  readonly clubName = AppConfig.clubName;
  readonly user = this.authService.currentUser;
  /** Up to two letters of the user name, for the avatar. */
  readonly userInitials = computed(() => {
    const name = (this.user()?.UserName ?? '').trim();
    const words = name.split(/\s+/).filter(Boolean);
    const letters = words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2);
    return letters.toUpperCase() || '?';
  });
  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('searchBox');
  /** Narrow screens: the menu is open over the page. */
  readonly menuOpen = signal(false);
  /** Wide screens: the user put the menu away to give the page the full width; kept on this device. */
  readonly navHidden = signal(this.readHidden());
  private readonly wideScreen = matchMedia(WIDE_SCREEN);
  private readonly isWide = signal(this.wideScreen.matches);
  readonly menuVisible = computed(() => (this.isWide() ? !this.navHidden() : this.menuOpen()));
  readonly menuLoadFailed = this.menuService.loadFailed;

  readonly menuSearch = signal('');
  private readonly searching = computed(() => this.menuSearch().trim() !== '');
  /** Folders closed by hand during a search (a search opens every folder); forgotten when the search changes. */
  private readonly searchClosed = signal<ReadonlySet<number>>(new Set());

  // The pages come from the user's menus (api/BackOffice/MyMenus), already in tree order, each under its folder (ParentId).
  // A page with no Route has no web page yet: shown, not clickable. The Dashboard is open to every user and sits above the tree.
  readonly menuTree = computed(() => {
    const nodes = new Map<number, NavNode>();
    const menus = this.menuService.menus();
    for (const m of menus) {
      nodes.set(m.MenuId, { id: m.MenuId, label: m.MenuName, path: this.menuService.routeFor(m), children: [] });
    }
    const roots: NavNode[] = [];
    for (const m of menus) {
      const node = nodes.get(m.MenuId)!;
      const parent = m.ParentId !== null ? nodes.get(m.ParentId) : undefined;
      (parent ? parent.children : roots).push(node);
    }
    return roots;
  });

  /** The tree cut down to what matches the search: a folder whose name matches keeps all it holds. */
  readonly visibleTree = computed(() => {
    const query = this.menuSearch().trim().toLowerCase();
    if (!query) {
      return this.menuTree();
    }
    const cut = (nodes: NavNode[]): NavNode[] =>
      nodes.flatMap((node) => {
        if (node.label.toLowerCase().includes(query)) {
          return [node];
        }
        const children = cut(node.children);
        return children.length ? [{ ...node, children }] : [];
      });
    return cut(this.menuTree());
  });

  private readonly expanded = signal<ReadonlySet<number>>(this.readExpanded());
  private readonly router = inject(Router);
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** The folders above the page that is open, so it is never hidden in a closed folder. */
  readonly activeFolderIds = computed(() => {
    const url = this.currentUrl().split(/[?#]/)[0];
    const path: number[] = [];
    const find = (nodes: NavNode[]): boolean =>
      nodes.some((node) => {
        if (node.path && (url === node.path || url.startsWith(node.path + '/'))) {
          return true;
        }
        path.push(node.id);
        if (find(node.children)) {
          return true;
        }
        path.pop();
        return false;
      });
    return find(this.menuTree()) ? new Set(path) : new Set<number>();
  });

  /** Where the open page sits in the menu: its folders, then the page itself. Empty on the Dashboard. */
  readonly trail = computed(() => {
    const folders = this.activeFolderIds();
    const url = this.currentUrl().split(/[?#]/)[0];
    const menus = this.menuService.menus();
    const page = menus.find((m) => {
      const path = this.menuService.routeFor(m);
      return !!path && (url === path || url.startsWith(path + '/'));
    });
    const labels = [...folders].map((id) => menus.find((m) => m.MenuId === id)?.MenuName ?? '');
    return page ? [...labels, page.MenuName] : [];
  });

  constructor() {
    const onWidth = (event: MediaQueryListEvent) => {
      this.isWide.set(event.matches);
      if (event.matches) {
        this.menuOpen.set(false); // the over-page menu and its backdrop do not carry over to a wide screen
      }
    };
    this.wideScreen.addEventListener('change', onWidth);
    inject(DestroyRef).onDestroy(() => this.wideScreen.removeEventListener('change', onWidth));

    // Opening a page opens the folders above it. Only a navigation (or the menus loading) does this, so the user can
    // still close that folder by hand: reading `expanded` untracked keeps a close from re-running this at once.
    effect(() => {
      const active = this.activeFolderIds();
      untracked(() => {
        const current = this.expanded();
        if ([...active].some((id) => !current.has(id))) {
          this.setExpanded(new Set([...current, ...active]));
        }
      });
    });
  }

  isOpen(id: number): boolean {
    return this.searching() ? !this.searchClosed().has(id) : this.expanded().has(id);
  }

  toggleFolder(id: number): void {
    if (this.searching()) {
      // Search results open every folder; a click closes or reopens one without touching the saved state.
      this.searchClosed.set(this.toggled(this.searchClosed(), id));
      return;
    }
    this.setExpanded(this.toggled(this.expanded(), id));
  }

  private toggled(ids: ReadonlySet<number>, id: number): Set<number> {
    const next = new Set(ids);
    if (!next.delete(id)) {
      next.add(id);
    }
    return next;
  }

  collapseAll(): void {
    this.setExpanded(new Set(this.activeFolderIds()));
    if (this.searching()) {
      this.searchClosed.set(new Set(this.allFolderIds(this.visibleTree())));
    }
  }

  onSearch(event: Event): void {
    this.menuSearch.set((event.target as HTMLInputElement).value);
    this.searchClosed.set(new Set());
  }

  clearSearch(): void {
    this.menuSearch.set('');
    this.searchClosed.set(new Set());
    this.searchBox()?.nativeElement.focus();
  }

  /** Enter opens the first page that matches; Escape clears the search. */
  onSearchKey(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      const first = this.firstPage(this.visibleTree());
      if (first) {
        event.preventDefault();
        this.router.navigateByUrl(first);
        this.menuSearch.set('');
        this.closeMenu();
      }
    } else if (event.key === 'Escape' && this.menuSearch()) {
      event.stopPropagation(); // clears only; a second Escape closes the menu on a narrow screen
      this.clearSearch();
    }
  }

  private firstPage(nodes: NavNode[]): string | null {
    for (const node of nodes) {
      const path = node.children.length ? this.firstPage(node.children) : node.path;
      if (path) {
        return path;
      }
    }
    return null;
  }

  /** Ctrl+K (Cmd+K on a Mac) shows the menu and puts the cursor in its search; Escape closes the menu over the page. */
  @HostListener('document:keydown', ['$event'])
  onDocumentKey(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && this.searchBox()) {
      event.preventDefault();
      if (!this.menuVisible()) {
        this.toggleMenu();
      }
      setTimeout(() => this.searchBox()?.nativeElement.select());
    } else if (event.key === 'Escape' && this.menuOpen()) {
      this.closeMenu();
    }
  }

  folderIcon(label: string): string {
    return FOLDER_ICONS[label.trim().toLowerCase()] ?? FOLDER_ICON;
  }

  /** The name cut where it matches the search, so the matching text can be marked. */
  highlight(label: string): LabelPart[] {
    const query = this.menuSearch().trim().toLowerCase();
    if (!query) {
      return [{ text: label, hit: false }];
    }
    const lower = label.toLowerCase();
    const parts: LabelPart[] = [];
    let from = 0;
    for (let at = lower.indexOf(query); at !== -1; at = lower.indexOf(query, from)) {
      if (at > from) {
        parts.push({ text: label.slice(from, at), hit: false });
      }
      parts.push({ text: label.slice(at, at + query.length), hit: true });
      from = at + query.length;
    }
    if (from < label.length) {
      parts.push({ text: label.slice(from), hit: false });
    }
    return parts;
  }

  private allFolderIds(nodes: NavNode[]): number[] {
    return nodes.flatMap((n) => (n.children.length ? [n.id, ...this.allFolderIds(n.children)] : []));
  }

  private setExpanded(ids: Set<number>): void {
    this.expanded.set(ids);
    try {
      localStorage.setItem(EXPANDED_KEY, JSON.stringify([...ids]));
    } catch {
      // Storage may be full or blocked; the tree still works for this visit.
    }
  }

  private readExpanded(): Set<number> {
    try {
      const ids = JSON.parse(localStorage.getItem(EXPANDED_KEY) ?? '[]');
      return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'number') : []);
    } catch {
      return new Set();
    }
  }

  ngOnInit(): void {
    this.menuService.load().subscribe();
  }

  retryMenu(): void {
    this.menuService.refresh();
  }

  toggleMenu(): void {
    if (!this.isWide()) {
      this.menuOpen.update((open) => !open);
      return;
    }
    this.navHidden.update((hidden) => !hidden);
    try {
      localStorage.setItem(HIDDEN_KEY, this.navHidden() ? '1' : '0');
    } catch {
      // Storage may be full or blocked; the choice still holds for this visit.
    }
  }

  private readHidden(): boolean {
    try {
      return localStorage.getItem(HIDDEN_KEY) === '1';
    } catch {
      return false;
    }
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }

  logout(): void {
    this.authService.logout();
  }
}
