/** One row of a grouped report, with what the page needs to draw its group's heading and total. */
export interface GroupedRow<G, R> {
  group: G;
  row: R;
  /** Place in its group, from 1. */
  number: number;
  isLast: boolean;
}

/**
 * The rows of all groups in one list, so [appGrid] can cut a grouped report into pages. The heading goes above the
 * first row of a group and of a page, the total under the row marked isLast.
 */
export function groupedRows<G, R>(groups: readonly G[], rowsOf: (group: G) => readonly R[]): GroupedRow<G, R>[] {
  return groups.flatMap((group) => {
    const rows = rowsOf(group);
    return rows.map((row, i) => ({ group, row, number: i + 1, isLast: i === rows.length - 1 }));
  });
}
