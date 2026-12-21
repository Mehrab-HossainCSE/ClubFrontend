import { Component, OnInit, inject, signal } from '@angular/core';
import { apiErrorMessage } from '../../shared/api-error';
import { FrontOfficeApiService } from '../../shared/front-office-api.service';
import { TableDto } from '../../shared/front-office.models';
import { SalesStore } from '../sales.store';
import { ChairView, TableVisualComponent } from '../table-visual/table-visual.component';

/** Legacy frmTableSelection: the area's tables, coloured by how many chairs are booked. */
@Component({
  selector: 'app-sales-tables',
  imports: [TableVisualComponent],
  templateUrl: './sales-tables.component.html',
  styleUrl: './sales-tables.component.scss',
})
export class SalesTablesComponent implements OnInit {
  readonly store = inject(SalesStore);
  private readonly api = inject(FrontOfficeApiService);

  readonly tables = signal<TableDto[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal('');
  readonly notice = signal(this.store.notice());

  ngOnInit(): void {
    this.store.notice.set('');
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.api.getTables(this.store.state().areaId ?? 0).subscribe({
      next: (tables) => {
        this.tables.set(tables);
        this.isLoading.set(false);
      },
      error: (error) => {
        this.errorMessage.set(apiErrorMessage(error, "Couldn't load the tables. Check your connection and try again."));
        this.isLoading.set(false);
      },
    });
  }

  status(table: TableDto): 'free' | 'partial' | 'full' {
    if (table.NoOfChair > 0 && table.Free <= 0) {
      return 'full';
    }
    return table.Booked > 0 ? 'partial' : 'free';
  }

  /** The chair count drawn around the table; the first ones drawn as booked. */
  chairs(table: TableDto): ChairView[] {
    return Array.from({ length: table.NoOfChair }, (_, i) => ({
      id: i,
      name: '',
      state: i < table.Booked ? 'booked' : 'free',
    }));
  }

  describe(table: TableDto): string {
    return `${table.TableName}: ${table.NoOfChair} chairs, ${table.Free} free, ${table.Booked} booked`;
  }

  choose(table: TableDto): void {
    this.store.chooseTable(table.TableId, table.TableName);
  }

  back(): void {
    this.store.goTo('area');
  }
}
