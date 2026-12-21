import { MemberDto, SubmitOrderResponse } from '../shared/front-office.models';

export type SalesStep = 'area' | 'table' | 'member' | 'menu' | 'done';

export interface CartOption {
  optionsId: string;
  groupName: string;
  name: string;
  qty: number;
}

export interface CartAddon {
  addonsId: string;
  name: string;
  qty: number;
}

export interface CartOpenItem {
  name: string;
  price: number;
  cpu: number;
  serviceChargePercent: number;
  department: number;
}

/** One item added to the order, with its options and addons. Kept in local storage, never sent until Submit. */
export interface CartLine {
  key: string;
  itemId: string;
  name: string;
  qty: number;
  options: CartOption[];
  addons: CartAddon[];
  instructionIds: number[];
  instructionText: string;
  priority: string;
  /** Options changed with Edit (D5). */
  optionsEdited: boolean;
  openItem: CartOpenItem | null;
}

/** Everything the sales flow has chosen so far, saved on this device per signed-in user. */
export interface SalesState {
  step: SalesStep;
  areaId: number | null;
  areaName: string;
  serviceTypeId: number | null;
  serviceName: string;
  serviceChargePercent: number;
  tableId: number | null;
  tableName: string;
  chairIds: number[];
  chairNames: string[];
  member: MemberDto | null;
  lines: CartLine[];
  selectedRowKey: string | null;
  result: SubmitOrderResponse | null;
}

export function emptySalesState(): SalesState {
  return {
    step: 'area',
    areaId: null,
    areaName: '',
    serviceTypeId: null,
    serviceName: '',
    serviceChargePercent: 0,
    tableId: null,
    tableName: '',
    chairIds: [],
    chairNames: [],
    member: null,
    lines: [],
    selectedRowKey: null,
    result: null,
  };
}
