import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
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
    const onWidth = (event: MediaQueryListEvent) => this.isWide.set(event.matches);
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
