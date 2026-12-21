import { Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { BackOfficeMenuService } from '../shared/back-office-menu.service';
import { BackOfficeUser, UserMenuRow, UserMenusResponse } from '../shared/back-office.models';

const FORBIDDEN = 'Your account does not have access to this page.';

type MenuFilter = 'all' | 'assigned' | 'unassigned';

interface MenuGroupView {
  name: string;
  menus: UserMenuRow[];
  /** Every menu of the group, whatever the search or filter shows. */
  allIds: number[];
  checkedCount: number;
}

/**
 * User Management: user-wise menu assignment (legacy UserWiseMenuDistribution).
 * The menus are the active rows of FB_UserMenu (synced in Company Setup); Save writes the ticked
 * MenuIds to UsersSM.WebMenuIds. The WinForms menus (UsersMenuIds) are not changed.
 * A user's saved menus open ticked; a tick not saved yet is marked "Will add", an untick "Will remove".
 */
@Component({
  selector: 'app-user-management',
  imports: [RouterLink],
  templateUrl: './user-management.component.html',
  styleUrl: './user-management.component.scss',
})
export class UserManagementComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  private readonly auth = inject(AuthService);
  private readonly menuService = inject(BackOfficeMenuService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly filters: { value: MenuFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'assigned', label: 'Assigned' },
    { value: 'unassigned', label: 'Not assigned' },
  ];

  // ---------- users ----------
  readonly users = signal<BackOfficeUser[] | null>(null);
  readonly isLoadingUsers = signal(true);
  readonly usersError = signal('');
  readonly search = signal('');
  readonly filteredUsers = computed(() => {
    const term = this.search().trim().toLowerCase();
    const users = this.users() ?? [];
    return term ? users.filter((u) => u.UserId.toLowerCase().includes(term) || u.UserName.toLowerCase().includes(term)) : users;
  });

  // ---------- the chosen user's menus ----------
  readonly selectedUserId = signal('');
  /** A user clicked while the current one has unsaved changes. */
  readonly pendingUserId = signal('');
  readonly detail = signal<UserMenusResponse | null>(null);
  readonly isLoadingDetail = signal(false);
  readonly detailError = signal('');

  /** What is saved for the user, and what is ticked now. */
  readonly saved = signal<ReadonlySet<number>>(new Set());
  readonly checked = signal<ReadonlySet<number>>(new Set());

  readonly menuSearch = signal('');
  readonly menuFilter = signal<MenuFilter>('all');

  readonly totalMenus = computed(() => this.detail()?.Menus.length ?? 0);
  readonly addedCount = computed(() => [...this.checked()].filter((id) => !this.saved().has(id)).length);
  readonly removedCount = computed(() => [...this.saved()].filter((id) => !this.checked().has(id)).length);
  readonly isDirty = computed(() => this.addedCount() + this.removedCount() > 0);

  readonly groups = computed<MenuGroupView[]>(() => {
    const term = this.menuSearch().trim().toLowerCase();
    const filter = this.menuFilter();
    const checked = this.checked();
    const saved = this.saved();
    const groups: MenuGroupView[] = [];

    for (const menu of this.detail()?.Menus ?? []) {
      const name = menu.MenuGroup || 'Other';
      let group = groups.find((g) => g.name === name);
      if (!group) {
        group = { name, menus: [], allIds: [], checkedCount: 0 };
        groups.push(group);
      }
      group.allIds.push(menu.MenuId);
      if (checked.has(menu.MenuId)) {
        group.checkedCount++;
      }

      const matchesSearch = !term || menu.MenuName.toLowerCase().includes(term) || name.toLowerCase().includes(term);
      // A row stays in view while its tick changes: Assigned = saved or ticked now, Not assigned = not saved.
      const isSaved = saved.has(menu.MenuId);
      const matchesFilter =
        filter === 'all' || (filter === 'assigned' ? isSaved || checked.has(menu.MenuId) : !isSaved);
      if (matchesSearch && matchesFilter) {
        group.menus.push(menu);
      }
    }
    return groups.filter((g) => g.menus.length > 0);
  });

  readonly isSaving = signal(false);
  readonly saveMessage = signal('');
  readonly saveError = signal('');

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(): void {
    this.isLoadingUsers.set(true);
    this.usersError.set('');
    this.api.getUsers().subscribe({
      next: (users) => {
        this.users.set(users);
        this.isLoadingUsers.set(false);
      },
      error: (error) => {
        this.usersError.set(apiErrorMessage(error, "Couldn't load the users. Try again.", FORBIDDEN));
        this.isLoadingUsers.set(false);
      },
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onMenuSearch(event: Event): void {
    this.menuSearch.set((event.target as HTMLInputElement).value);
  }

  /** Opens a user; with unsaved changes, asks first (in the page). */
  selectUser(userId: string, event?: Event): void {
    if (userId === this.selectedUserId()) {
      return;
    }
    if (this.isDirty()) {
      // Keep the current user chosen until the change is saved or dropped (the browser has moved the radio already).
      if (event) {
        (event.target as HTMLInputElement).checked = false;
        const current = this.host.nativeElement.querySelector<HTMLInputElement>(
          `input[name="user-management-user"][value="${CSS.escape(this.selectedUserId())}"]`
        );
        if (current) {
          current.checked = true;
        }
      }
      this.pendingUserId.set(userId);
      return;
    }
    this.openUser(userId);
  }

  discardAndOpen(): void {
    const userId = this.pendingUserId();
    this.pendingUserId.set('');
    if (userId) {
      this.openUser(userId);
    }
  }

  stay(): void {
    this.pendingUserId.set('');
  }

  private openUser(userId: string): void {
    this.selectedUserId.set(userId);
    this.saveMessage.set('');
    this.saveError.set('');
    this.menuSearch.set('');
    this.menuFilter.set('all');
    this.loadDetail();
  }

  loadDetail(): void {
    const userId = this.selectedUserId();
    if (!userId) {
      return;
    }
    this.isLoadingDetail.set(true);
    this.detailError.set('');
    this.detail.set(null);
    this.api.getUserMenus(userId).subscribe({
      next: (result) => {
        // Ignore an answer for a user who is no longer the chosen one.
        if (userId !== this.selectedUserId()) {
          return;
        }
        const assigned = new Set(result.Data?.AssignedMenuIds ?? []);
        this.detail.set(result.Data ?? null);
        this.saved.set(assigned);
        this.checked.set(new Set(assigned));
        this.isLoadingDetail.set(false);
      },
      error: (error) => {
        if (userId !== this.selectedUserId()) {
          return;
        }
        this.detailError.set(apiErrorMessage(error, "Couldn't load the user's menus. Try again.", FORBIDDEN));
        this.isLoadingDetail.set(false);
      },
    });
  }

  isChecked(menuId: number): boolean {
    return this.checked().has(menuId);
  }

  /** 'saved' (assigned and kept), 'add' (ticked, not saved yet), 'remove' (saved, unticked) or '' (not assigned). */
  state(menuId: number): 'saved' | 'add' | 'remove' | '' {
    const isSaved = this.saved().has(menuId);
    const isChecked = this.checked().has(menuId);
    if (isSaved && isChecked) return 'saved';
    if (isChecked) return 'add';
    if (isSaved) return 'remove';
    return '';
  }

  toggle(menuId: number): void {
    this.setChecked([menuId], !this.checked().has(menuId));
  }

  /** Ticks the whole group, or clears it when every menu of it is ticked already. */
  toggleGroup(group: MenuGroupView): void {
    this.setChecked(group.allIds, group.checkedCount < group.allIds.length);
  }

  selectAll(): void {
    this.setChecked((this.detail()?.Menus ?? []).map((m) => m.MenuId), true);
  }

  clearAll(): void {
    this.setChecked([...this.checked()], false);
  }

  undo(): void {
    this.checked.set(new Set(this.saved()));
    this.pendingUserId.set('');
    this.saveMessage.set('');
    this.saveError.set('');
  }

  private setChecked(ids: number[], value: boolean): void {
    this.saveMessage.set('');
    this.checked.update((set) => {
      const next = new Set(set);
      for (const id of ids) {
        if (value) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }
      return next;
    });
  }

  save(): void {
    const userId = this.selectedUserId();
    if (!userId || this.isSaving() || !this.isDirty()) {
      return;
    }
    this.saveMessage.set('');
    this.saveError.set('');
    this.isSaving.set(true);
    const menuIds = [...this.checked()].sort((a, b) => a - b);
    this.api.saveUserMenus({ UserId: userId, MenuIds: menuIds }).subscribe({
      next: (result) => {
        this.isSaving.set(false);
        this.saved.set(new Set(menuIds));
        this.pendingUserId.set('');
        this.saveMessage.set(result.Messages?.[0] ?? 'User Permision Saved Successfully');
        this.users.update((users) => users?.map((u) => (u.UserId === userId ? { ...u, AssignedMenuCount: menuIds.length } : u)) ?? null);
        // Your own menus changed: update the sidebar now.
        if (userId === this.auth.currentUser()?.UserId) {
          this.menuService.refresh();
        }
      },
      error: (error) => {
        this.isSaving.set(false);
        this.saveError.set(apiErrorMessage(error, "Couldn't save the menus. Try again.", FORBIDDEN));
      },
    });
  }
}
