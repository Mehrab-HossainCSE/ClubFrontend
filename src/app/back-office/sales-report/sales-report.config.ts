import { SalesReportKind } from '../shared/sales-report-api.service';

export type SalesReportField =
  | 'time'
  | 'category' // with the item of that category
  | 'kitchen'
  | 'serviceType'
  | 'waiter'
  | 'area'
  | 'member'
  | 'cardNo'
  | 'memberType'
  | 'activeStatus'
  | 'invoiceStatus';

export interface SalesReportConfig {
  /** Page heading: the menu name. */
  heading: string;
  /** Period shown when the page opens; it always ends today. */
  startsOn: 'month' | 'year' | 'today';
  fields: SalesReportField[];
  /** Layouts of the report (the legacy buttons); fields overrides the filters that layout uses. */
  types?: { value: string; label: string; fields?: SalesReportField[] }[];
}

const MEMBER_FIELDS: SalesReportField[] = ['serviceType', 'memberType', 'activeStatus', 'member', 'cardNo'];

/** Filters of the legacy report forms (R008 - R019, R027, R031). */
export const SALES_REPORTS: Record<SalesReportKind, SalesReportConfig> = {
  SalesSummary: { heading: 'Sales Summary Report', startsOn: 'month', fields: [] },
  SalesDetails: { heading: 'Sales Details Report', startsOn: 'month', fields: ['serviceType'] },
  WaiterWise: { heading: 'Waiter Wise Sales Summary Report', startsOn: 'month', fields: ['waiter'] },
  ItemWise: {
    heading: 'Item Wise Sale Summary Report',
    startsOn: 'month',
    fields: ['category', 'kitchen', 'serviceType'],
    types: [
      { value: 'Summary', label: 'Summary' },
      { value: 'Category', label: 'By category' },
      { value: 'Complementary', label: 'Complementary', fields: [] },
      { value: 'NonInventory', label: 'Non inventory' },
    ],
  },
  CategoryWise: { heading: 'Category Wise Item Sale Report', startsOn: 'month', fields: ['category'] },
  MonthWise: { heading: 'Month Wise Sale Report', startsOn: 'year', fields: ['category'] },
  TopSeller: { heading: 'Top Seller Report', startsOn: 'month', fields: ['category'] },
  WorstSeller: { heading: 'Worst Seller Report', startsOn: 'month', fields: ['category'] },
  TimeWise: { heading: 'Time Wise Sale Report', startsOn: 'month', fields: ['time', 'category'] },
  MemberSales: {
    heading: 'Member Sales Report',
    startsOn: 'month',
    fields: MEMBER_FIELDS,
    types: [
      { value: 'Summary', label: 'Summary' },
      { value: 'Details', label: 'Details', fields: ['category', ...MEMBER_FIELDS] },
    ],
  },
  AreaWise: {
    heading: 'Area Wise Sales Report',
    startsOn: 'month',
    fields: ['area', 'category'],
    types: [
      { value: 'Summary', label: 'Summary' },
      { value: 'Details', label: 'Details' },
    ],
  },
  SalesVoid: { heading: 'Sales Void Report', startsOn: 'month', fields: ['category'] },
  ProductionVsSale: { heading: 'Production vs Sale Report', startsOn: 'today', fields: [] },
  PaidUnpaid: { heading: 'Paid/Unpaid Invoice Report', startsOn: 'month', fields: ['invoiceStatus'] },
};
