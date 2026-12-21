/** Report heading: Company Setup (CompanyInfo) name, address, VAT no and logo path. */
export interface ReportCompany {
  CompanyName: string;
  CompanyAddress: string;
  VATRegNo: string;
  /** e.g. /uploads/company/logo-20261220103000.png (on the API server), or empty. */
  LogoUrl: string;
}

export interface ReportResponse<T> {
  Company: ReportCompany;
  GeneratedAt: string;
  GeneratedBy: string;
  Rows: T[];
}

/** One filter as printed under the report title, e.g. Kitchen: Warehouse. */
export interface ReportFilter {
  label: string;
  value: string;
}

export interface ReportOption {
  Id: number;
  Name: string;
}

export interface StockReportLookups {
  Groups: ReportOption[];
  Materials: (ReportOption & { GroupId: number })[];
  Kitchens: ReportOption[];
  /** Suppliers that have received raw materials. */
  ReceiveSuppliers: ReportOption[];
}

/** Stock table ShopId of the warehouse (legacy LoadKitchen: ID 9999 "Warehouse"). */
export const WAREHOUSE_ID = 9999;
/** "All" in the legacy filters. */
export const ALL_ID = -1;

// ---------- Raw Material Stock Report (R001) ----------

export type StockBalanceFilter = 'All' | 'WithoutZero' | 'NegativeOrZero';

export interface RawMaterialStockRow {
  ShopId: string;
  DepartmentName: string;
  RawMeterialId: number;
  Name: string;
  UnitName: string;
  ExpireDate: string | null;
  CPU: number;
  RcvQty: number;
  BonusQty: number;
  SalesQty: number;
  SalesRQty: number;
  SupRetQty: number;
  DMLQty: number;
  WoffQty: number;
  WonQty: number;
  BalQty: number;
  BalanceValue: number;
}

// ---------- RawMaterial Consumption Report (R002) ----------

/** One raw material used by one sold line; SaleQty / SaleItemPrice only on the line's first raw material. */
export interface RawMaterialConsumptionRow {
  Invoice: string;
  SaleDT: string | null;
  RawMaterialId: number;
  RawMaterialName: string;
  GroupName: string;
  UnitName: string;
  SaleItemName: string;
  SaleItemGroup: string;
  RawMaterialSQty: number;
  RawMaterialRQty: number;
  RawMaterialCPU: number;
  SaleQty: number;
  SaleItemPrice: number;
}

export interface NonInventorySaleRow {
  ItemId: string;
  ItemName: string;
  CategoryName: string;
  RPU: number;
  SaleQty: number;
  DiscAmount: number;
  ServiceCharge: number;
  Vat: number;
  SaleAmount: number;
}

export interface RawMaterialConsumptionReport extends ReportResponse<RawMaterialConsumptionRow> {
  NonInventory: NonInventorySaleRow[];
}

// ---------- Raw Material Receive Report (R003) ----------

export type ReceiveReportType = 'Details' | 'Summary' | 'SupplierSummary';

/** A received line, or a supplier return of it (RowType RETURN: negative quantity and amount). */
export interface RawMaterialReceiveDetailRow {
  ChallanNo: string;
  Ref: string;
  RecDT: string | null;
  RawMeterialID: number;
  Name: string;
  GroupName: string;
  UnitName: string;
  SupplierName: string;
  ExpireDate: string | null;
  CPU: number;
  QtyRec: number;
  BonusQty: number;
  AddCost: number;
  ItemTotalAmt: number;
  RowType: string;
}

export interface RawMaterialReceiveSummaryRow {
  RawMeterialID: number;
  Name: string;
  GroupName: string;
  UnitName: string;
  SupplierName: string;
  CPU: number;
  QtyRec: number;
  BonusQty: number;
  /** Added cost included. */
  ItemTotalAmt: number;
}

export interface RawMaterialReceiveSupplierRow {
  SupplierId: number;
  SupplierName: string;
  ItemTotalAmt: number;
}

export interface RawMaterialReceiveReport {
  Company: ReportCompany;
  GeneratedAt: string;
  GeneratedBy: string;
  Type: number;
  Details: RawMaterialReceiveDetailRow[];
  Summary: RawMaterialReceiveSummaryRow[];
  Suppliers: RawMaterialReceiveSupplierRow[];
}

// ---------- Raw Material Damage & Lost Report (R004) / Raw Material Return Report (R005) ----------

/** Same filters for both reports. Dates as yyyy-MM-dd. */
export interface StockOutReportFilter {
  FromDate: string;
  ToDate: string;
  SupplierId: number;
  GroupId: number;
  RawMaterialId: number;
}

/** A damaged or lost line. DamgeQty is in the line's own unit (UnitName). */
export interface DamageLostRow {
  ChallanNo: string;
  ReturnDate: string | null;
  RawMeterialID: number;
  Name: string;
  GroupName: string;
  UnitName: string;
  SupplierName: string;
  ExpireDate: string | null;
  ReturnStockCPU: number;
  DamgeQty: number;
  Remarks: string;
}

/** A line returned to the supplier. ChallanSL is the receive challan it came from. */
export interface SupplierReturnRow {
  ReturnChallanNo: string;
  ChallanSL: string;
  ReturnDate: string | null;
  RawMeterialID: number;
  Name: string;
  GroupName: string;
  UnitName: string;
  SupplierName: string;
  ExpireDate: string | null;
  ReturnStockCPU: number;
  ReturnQty: number;
  Remarks: string;
}

// ---------- Periodical Stock Report (R026) ----------

/** One raw material over the period, in its purchase unit. Closing = Opening + Received - Issued + IssueReturned - Damaged - Returned + Gain - Loss. */
export interface PeriodicalStockRow {
  RawMeterialId: number;
  Name: string;
  GroupName: string;
  UnitName: string;
  Opening: number;
  Received: number;
  Issued: number;
  IssueReturned: number;
  Damaged: number;
  Returned: number;
  Gain: number;
  Loss: number;
  Closing: number;
  CPU: number;
}
