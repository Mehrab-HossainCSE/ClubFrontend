import { Component, computed, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

export type ChairState = 'free' | 'booked' | 'selected';

export interface ChairView {
  id: number;
  name: string;
  state: ChairState;
}

/**
 * Where one chair sits: its centre and the outward direction it slides on hover, in layout units;
 * rot turns the small top-down chair so its back faces away from the table (degrees).
 */
interface Seat {
  x: number;
  y: number;
  dx: number;
  dy: number;
  rot: number;
}

/**
 * Layout sizes in layout units (1 unit = 1rem at full size): chair card width and height,
 * the gap between a chair and the table, the gap between neighbouring chairs, the table
 * edge left free past the end chairs, the smallest table side, and room for the hover slide.
 */
const LAYOUT = {
  lg: { w: 5, h: 5.5, tableGap: 1.25, chairGap: 1.25, endPad: 0.75, minSide: 8.5, margin: 1.5 },
  sm: { w: 1.75, h: 1.75, tableGap: 0.2, chairGap: 0.3, endPad: 0.3, minSide: 4, margin: 0.6 },
} as const;

type Layout = (typeof LAYOUT)['lg' | 'sm'];

/**
 * A wooden table with its chairs seated along its four sides, numbered clockwise from the
 * top left. Small and decorative on the tables step; large with a button per chair, and the
 * seat counts on the table, on the chairs step. The table grows with its chairs so none
 * overlap, and the whole drawing scales down to fit a narrow container.
 */
@Component({
  selector: 'app-table-visual',
  imports: [NgTemplateOutlet],
  templateUrl: './table-visual.component.html',
  styleUrl: './table-visual.component.scss',
})
export class TableVisualComponent {
  readonly label = input.required<string>();
  readonly chairs = input.required<ChairView[]>();
  readonly size = input<'sm' | 'lg'>('sm');
  readonly interactive = input(false);
  readonly chairClick = output<ChairView>();

  readonly freeCount = computed(() => this.chairs().filter((c) => c.state === 'free').length);
  readonly selectedCount = computed(() => this.chairs().filter((c) => c.state === 'selected').length);
  readonly bookedCount = computed(() => this.chairs().filter((c) => c.state === 'booked').length);

  readonly layout = computed(() => this.arrange(this.chairs().length, LAYOUT[this.size()]));

  chairLabel(chair: ChairView): string {
    const state = chair.state === 'booked' ? 'booked' : chair.state === 'selected' ? 'selected' : 'free';
    return `Chair ${chair.name}, ${state}`;
  }

  private arrange(n: number, l: Layout) {
    // Spread the chairs over the sides: top and bottom first, as the cards are narrower than tall.
    const base = Math.floor(n / 4);
    const rest = n % 4;
    const top = base + (rest > 0 ? 1 : 0);
    const bottom = base + (rest > 1 ? 1 : 0);
    const right = base + (rest > 2 ? 1 : 0);
    const left = base;

    const length = (count: number, along: number) =>
      count === 0 ? 0 : count * along + (count - 1) * l.chairGap + 2 * l.endPad;
    const tableW = Math.max(l.minSide, length(Math.max(top, bottom), l.w));
    const tableH = Math.max(l.minSide, length(Math.max(left, right), l.h));

    // Centres along one side, evenly spread between the table's ends.
    const along = (count: number, side: number, size: number): number[] => {
      if (count === 1) return [0];
      const gap = (side - 2 * l.endPad - count * size) / (count - 1);
      return Array.from({ length: count }, (_, j) => -side / 2 + l.endPad + size / 2 + j * (size + gap));
    };

    const outY = tableH / 2 + l.tableGap + l.h / 2;
    const outX = tableW / 2 + l.tableGap + l.w / 2;
    const seats: Seat[] = [
      ...along(top, tableW, l.w).map((x) => ({ x, y: -outY, dx: 0, dy: -1, rot: 0 })),
      ...along(right, tableH, l.h).map((y) => ({ x: outX, y, dx: 1, dy: 0, rot: 90 })),
      ...along(bottom, tableW, l.w).reverse().map((x) => ({ x, y: outY, dx: 0, dy: 1, rot: 180 })),
      ...along(left, tableH, l.h).reverse().map((y) => ({ x: -outX, y, dx: -1, dy: 0, rot: 270 })),
    ];

    return {
      seats,
      tableW,
      tableH,
      boxW: tableW + 2 * (l.tableGap + l.w) + l.margin,
      boxH: tableH + 2 * (l.tableGap + l.h) + l.margin,
    };
  }
}
