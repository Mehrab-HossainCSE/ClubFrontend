// Item Setup pages: Items Options, Excel upload, Non Saleble Item
// (ClubManagement.Models.BackOffice.ItemsOptionsModels, ItemExcelModels, NonSalebleItemModels).

import { ItemCategoryOption, SetupOption } from './back-office.models';

// ---------- Items Options ----------

export interface ItemsOptionsItem {
  /** Items.Item_id. */
  ItemId: string;
  Name: string;
  CategoryId: string;
  IsActive: boolean;
  IsOptionsAvailable: boolean;
}

export interface ItemsOptionsOption {
  /** Options.OptionsID ("O001"). */
  Id: string;
  Name: string;
  KitchenName: string;
}

export interface ItemsOptionsSetupResponse {
  Categories: ItemCategoryOption[];
  Items: ItemsOptionsItem[];
  Options: ItemsOptionsOption[];
  CanDelete: boolean;
}

export interface ItemOptionGroup {
  GroupName: string;
  /** 0 = optional, 1 = at least one. */
  MinOption: number;
  MaxOption: number;
  OptionIds: string[];
}

export interface ItemOptionGroupsResponse {
  ItemId: string;
  Groups: ItemOptionGroup[];
  /** The name the next new group gets; empty when the item can't have another one. */
  NextGroupName: string;
}

/** No GroupName adds a new group. */
export interface SaveItemOptionGroupRequest {
  ItemId: string;
  GroupName: string | null;
  MinOption: number | null;
  MaxOption: number | null;
  OptionIds: string[];
}

// ---------- Excel upload ----------

export type ItemExcelSheetKey = 'Category' | 'Kitchen' | 'Options' | 'Addons' | 'Item' | 'ItemsOptions';

export interface ItemExcelRow {
  RowNumber: number;
  /** In Columns order. */
  Values: string[];
  /** Why the row can't be uploaded; empty when it can. */
  Problem: string;
}

export interface ItemExcelSheet {
  Sheet: ItemExcelSheetKey;
  /** The sheet's name in the workbook ("OptionList"). */
  SheetName: string;
  Title: string;
  Found: boolean;
  /** Why the whole sheet can't be read; empty when it can. */
  Problem: string;
  Columns: string[];
  Rows: ItemExcelRow[];
}

export interface ItemExcelReadResponse {
  Sheets: ItemExcelSheet[];
}

export interface ItemExcelUploadResult {
  Sheet: ItemExcelSheetKey;
  RowsSaved: number;
}

// ---------- Non Saleble Item ----------

export interface NonSalebleItem {
  Id: number;
  ItemId: number;
  Name: string;
  CategoryId: number;
  CategoryName: string;
  CostValue: number;
}

export interface NonSalebleItemsResponse {
  Items: NonSalebleItem[];
  Categories: SetupOption[];
  CanDelete: boolean;
}

export interface SaveNonSalebleItemRequest {
  Id: number | null;
  Name: string;
  CategoryId: number | null;
  CostValue: number | null;
}
