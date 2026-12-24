import { Component, computed, input } from '@angular/core';
import { initials } from '../sales-pricing';

/** The picture of an item or category from the database, or its initials when it has none. Decorative: the name is shown beside it. */
@Component({
  selector: 'app-fo-thumb',
  templateUrl: './fo-thumb.component.html',
  styleUrl: './fo-thumb.component.scss',
})
export class FoThumbComponent {
  readonly url = input<string | null | undefined>(null);
  readonly name = input.required<string>();
  /** sm 2rem (categories), md 3rem (member bar), lg 4.5rem, xl fills its parent (item card photo). */
  readonly size = input<'sm' | 'md' | 'lg' | 'xl'>('lg');

  readonly letters = computed(() => initials(this.name()));
}
