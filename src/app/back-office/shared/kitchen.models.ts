// ---------- Kitchen Display ----------

export type KotStatus = 'NEW' | 'PROCESSING' | 'COMPLETE';

export interface KitchenOrderItem {
  ItemName: string;
  /** Still to make; 0 for an item whose options carry the quantity. */
  Qty: number;
  IsVoided: boolean;
  /** An option or add-on line under its item. */
  IsExtra: boolean;
}

export interface KitchenOrder {
  Kot: string;
  KotNumber: string;
  Status: KotStatus | string;
  Invoice: string;
  SaleDate: string | null;
  ServeDate: string | null;
  Area: string;
  TableNo: string;
  MembershipNo: string;
  MemberName: string;
  ServiceName: string;
  OrderFrom: string;
  Items: KitchenOrderItem[];
}

export interface KitchenDisplayData {
  KitchenId: number | null;
  KitchenName: string;
  CanChooseKitchen: boolean;
  Kitchens: { Id: number; Name: string }[];
  Orders: KitchenOrder[];
  LoadedAt: string;
}

export interface KitchenVoidLine {
  ItemId: string;
  ItemSl: number;
  ItemName: string;
  Qty: number;
  /** Options and add-ons follow their item; they can't be ticked. */
  IsExtra: boolean;
}

export interface KitchenVoidLines {
  Kot: string;
  Invoice: string;
  Lines: KitchenVoidLine[];
}

// ---------- Item Order Hold ----------

export interface ItemHold {
  ItemId: string;
  ItemName: string;
  IsActive: boolean;
}
