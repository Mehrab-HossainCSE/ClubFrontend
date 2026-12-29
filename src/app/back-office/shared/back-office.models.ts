import { ApiResult } from '../../core/auth/auth.models';

/** Result body of the Back Office API (ClubManagement.Models.Responses.Result<T>). */
export interface BackOfficeResult<T = unknown> extends ApiResult {
  Data?: T;
}

export interface RawMaterialPurchaseOrderData {
  LoadedRequisitionNo: string;
  Suppliers: { Id: number; Name: string }[];
  Groups: { Id: number; Name: string }[];
  Materials: { Id: number; GroupId: number; Name: string; UnitId: number; UnitName: string; Cpu: number }[];
  Requisitions: { PoNo: string; SupplierId: number }[];
  Lines: { RawMaterialId: number; RawMaterialName: string; UnitId: number; UnitName: string; AppCost: number; OrderQty: number; SupplierId: string; OrderApprovedQty: number }[];
}
export interface RawMaterialRequisitionData {
  Suppliers: { Id: number; Name: string }[];
  Groups: { Id: number; Name: string }[];
  Materials: { Id: number; GroupId: number; Name: string; UnitId: number; UnitName: string; Cpu: number }[];
  Lines: { RawMaterialId: number; RawMaterialName: string; UnitId: number; UnitName: string; AppCost: number; OrderQty: number; SupplierId: string }[];
}
export interface RequisitionApprovalData {
  Requisitions: { PoNo: string; PoDate: string; SupplierName: string; TotalQty: number; TotalValue: number }[];
  Details: { RawMaterialId: number; RawMaterialName: string; UnitId: number; UnitName: string; AppCost: number; OrderQty: number; OrderApprovedQty: number }[];
}
export interface ReceivingData { TracksExpiry: boolean; Suppliers: { Id: number; Name: string }[]; PurchaseOrders: { PoNo: string; SupplierId: number; SupplierName: string; DeliveryDate: string }[]; }
export interface UnreceivedPurchaseOrderLine { RawMaterialId: number; RawMaterialName: string; UnitId: number; UnitName: string; AppCost: number; OrderQty: number; RcvQty: number; ConversionRate: number; }
export interface StockOperationData { Suppliers: { Id: number; Name: string }[]; Lots: { RawMaterialId: number; RawMaterialName: string; UnitId: number; UnitName: string; ExpireDate: string; Cpu: number; BalanceQty: number }[]; }
export interface ChallanReturnData { Suppliers: { Id: number; Name: string }[]; Challans: { ChallanNo: string; SupplierId: number; SupplierName: string; PostedDate: string }[]; }

export interface PreparationItemData { Items: { Id: number; Name: string; UnitId: number; UnitName: string }[]; Requisitions: { Code: number; Name: string; Unit: string; ReqQty: number }[]; }
export interface PreparationItemPreview { ItemName: string; UnitId: number; UnitName: string; Lines: { ElementCode: number; ElementName: string; UnitName: string; ElementType: string; RequiredQty: number; BalanceQty: number; IsNonInventory: boolean }[]; }
export interface PreparationDonationData { Lots: { Id: number; BatchNo: string; ItemId: string; ItemName: string; ItemQty: number; UnitId: number; UnitName: string; ExpiryDate: string }[]; }
export interface PreparationDonationRequest { ItemId: string; ItemQty: number; Remarks: string; }
export interface StockReconciliationData { Locations: SetupOption[]; Groups: SetupOption[]; Materials: SetupOption[]; }
export interface StockReconciliationLot { RawMaterialId: number; RawMaterialName: string; GroupId: number; GroupName: string; UnitName: string; ExpireDate: string; Cpu: number; RecipeCpu: number; StockQty: number; PhysicalQty: number | null; ImbalanceQty: number; }
export interface StockReconciliationHistory { StockReconciliationNo: string; CreateDate: string; LocationName: string; LineCount: number; }
export interface NonSaleableInventoryOperationData { Categories: SetupOption[]; Items: { Id: number; Name: string; CategoryId: number; CategoryName: string; CostValue: number }[]; Stocks: { ItemId: number; ItemName: string; CategoryId: number; CategoryName: string; CostValue: number; BalanceQty: number }[]; }
export interface NonSaleableInventoryHistory { ChallanNo: string; CreateDate: string; LineCount: number; TotalQty: number; }

/** A Back Office page the signed-in user may open (api/BackOffice/MyMenus). */
export interface MyMenu {
  MenuId: number;
  /** The folder that holds this menu in the sidebar; null at the top. */
  ParentId: number | null;
  MenuName: string;
  MenuGroup: string;
  Route: string;
}

// ---------- Company Setup ----------

export interface CompanyInfo {
  CompanyName: string;
  CompanyAddress: string;
  VATRegNo: string;
  OwnerInfo: string;
  /** Logo path on the API server (/uploads/company/...). Read only: set by uploadCompanyLogo / removeCompanyLogo, not by saveCompany. */
  ImageUrl?: string;
}

export type MenuSyncStatus = 'New' | 'Changed' | 'UpToDate' | 'Removed';

export interface MenuSyncItem {
  MenuId: number;
  ParentId: number | null;
  MenuName: string;
  MenuGroup: string;
  Route: string;
  Serial: number;
  Status: MenuSyncStatus;
}

export interface MenuSyncResponse {
  Items: MenuSyncItem[];
  Inserted: number;
  Updated: number;
  Deactivated: number;
}

// ---------- Software Configuration ----------

/** The settings legacy FrmGlobalSetup shows (SoftwareConfiguration). Times are HH:mm or HH:mm:ss. */
export interface SoftwareConfiguration {
  NowServingDisplayTime: number | null;
  AllowWithoutStockSale: boolean;
  DisableHold: boolean;
  HappyHourStart: string;
  HappyHourEnd: string;
  CashCodeId: string;
  CashCodeName: string;
  CreditCardCodeId: string;
  CreditCardCodeName: string;
  UnEarnedRevenueCode: string;
  UnEarnedRevenueName: string;
  SalesCodeId: string;
  SalesCodeName: string;
  CheuqeCodeId: string;
  CheuqeCodeName: string;
  CouponCodeId: string;
  CouponCodeTitle: string;
  ContributionCodeId: string;
  ContributionCodeName: string;
  ComplementaryCode: string;
  ComplementaryTitle: string;
  NonRevSalesCode: string;
  NonRevSalesTitle: string;
  ServiceCode: string;
  ServiceTitle: string;
}

// ---------- Counter Management ----------

export interface Counter {
  CounterId: string;
  MacAddress: string;
  InvoicePrintCopy: number | null;
}

export interface CountersResponse {
  Counters: Counter[];
  /** The id a new counter will get; the save decides it again. */
  NextCounterId: string;
}

/** No CounterId adds a counter; a CounterId updates it. */
export interface SaveCounterRequest {
  CounterId: string | null;
  MacAddress: string;
  InvoicePrintCopy: number | null;
}

// ---------- Kitchen Management ----------

export interface Kitchen {
  Id: number;
  Name: string;
  PrinterName: string;
}

export interface KitchensResponse {
  Kitchens: Kitchen[];
  /** Printer names already in use (kitchens and areas), offered as suggestions. */
  PrinterNames: string[];
  /** The user may delete (UsersSM.isDeletePermission = 'Y'). */
  CanDelete: boolean;
}

/** No Id adds a kitchen; an Id updates it. */
export interface SaveKitchenRequest {
  Id: number | null;
  Name: string;
  PrinterName: string;
}

// ---------- VAT Setup ----------

/** GlobalSetup.VATPrcnt: 0 to 100, at most 4 decimals. */
export interface VatSetup {
  VatPercent: number | null;
}

// ---------- Printer Setup ----------

export interface AreaPrinter {
  AreaId: number;
  Name: string;
  PrinterName: string;
}

export interface PrinterSetupResponse {
  /** Every area, in AreaId order. */
  Areas: AreaPrinter[];
  /** Printer names already in use (kitchens and areas), offered as suggestions. */
  PrinterNames: string[];
}

export interface SavePrinterSetupRequest {
  Areas: { AreaId: number; PrinterName: string }[];
}

// ---------- Unit Type ----------

export interface UnitType {
  Id: number;
  Name: string;
}

/** No Id adds a unit; an Id updates it. */
export interface SaveUnitTypeRequest {
  Id: number | null;
  Name: string;
}

// ---------- Supplier Type / Supplier Payment Type ----------

/** A supplier type or a supplier payment type, with how many suppliers use it. */
export interface SupplierLookup {
  Id: number;
  Name: string;
  SupplierCount: number;
}

/** No Id adds a row; an Id updates it. */
export interface SaveSupplierLookupRequest {
  Id: number | null;
  Name: string;
}

// ---------- Member Category ----------

export interface MemberCategory {
  Id: number;
  Name: string;
  IsActive: boolean;
  IsSubscribed: boolean;
  MemberCount: number;
}

export interface SaveMemberCategoryRequest {
  Id: number | null;
  Name: string;
  IsActive: boolean;
  IsSubscribed: boolean;
}

// ---------- Member ----------

export interface Member {
  PrvCusId: string;
  CusCategory: string;
  CusName: string;
  Phone: string;
  Email: string;
  ClubName: string;
  CardNo: string;
  MembershipNo: string;
  Active: string;
  IsMasterMember: boolean;
  CreditLimit: number;
}

export interface MembersResponse {
  Members: Member[];
  Categories: SetupOption[];
}

export interface SaveMemberRequest {
  PrvCusId: string | null;
  CusName: string;
  CusCategory: string;
  Phone: string;
  Email: string;
  ClubName: string;
  CardNo: string;
  MembershipNo: string;
  Active: string;
  IsMasterMember: boolean;
  CreditLimit: number;
  Pin: string;
}

export interface MemberTopup {
  TopupId: string;
  MemberId: string;
  MemberName: string;
  Amount: number;
  Date: string;
  PayType: string;
  BankCardName: string;
  ChequeCardNo: string;
}

export interface MemberTopupPayTypeRequest {
  TopupId: string;
  PayType: string;
  BankCardName: string;
  ChequeCardNo: string;
}

export interface ChangeMemberPinRequest {
  CardNo: string;
  CurrentPin: string;
  NewPin: string;
}

// ---------- Supplier Management ----------

export interface Supplier {
  Id: number;
  SupplierTypeId: number;
  SupplierTypeName: string;
  Name: string;
  AccountCode: string;
  Address: string;
  Phone: string;
  Email: string;
  ContactPerson: string;
  /** yyyy-MM-dd; empty when none is stored. */
  Doe: string;
  PaymentTypeId: number;
  PaymentTypeName: string;
  QbAccountName: string;
}

export interface SetupOption {
  Id: number;
  Name: string;
}

export interface SuppliersResponse {
  Suppliers: Supplier[];
  SupplierTypes: SetupOption[];
  PaymentTypes: SetupOption[];
}

/** No Id adds a supplier; an Id updates it. */
export interface SaveSupplierRequest {
  Id: number | null;
  SupplierTypeId: number | null;
  Name: string;
  AccountCode: string;
  Address: string;
  Phone: string;
  Email: string;
  ContactPerson: string;
  /** yyyy-MM-dd */
  Doe: string;
  PaymentTypeId: number | null;
  QbAccountName: string;
}

// ---------- Raw Material Group ----------

export interface RawMaterialGroup {
  Id: number;
  /** The group code legacy shows ("001"...). */
  Code: string;
  Name: string;
  /** Raw materials in the group (a group in use can't be deleted). */
  RawMaterialCount: number;
}

/** No Id adds a group; an Id updates it. */
export interface SaveRawMaterialGroupRequest {
  Id: number | null;
  Name: string;
}

// ---------- Raw Material ----------

export interface RawMaterial {
  Id: number;
  Name: string;
  GroupId: number;
  GroupName: string;
  UnitTypeId: number;
  UnitName: string;
  /** CPU as stored. */
  Cpu: number;
  /** CPU of the latest receiving; null when never received. Legacy fills the form's cost with it on edit. */
  LastPurchaseCpu: number | null;
  Rol: number;
  RecipeCpu: number;
  RecipeUnitTypeId: number;
  RecipeUnitName: string;
  ConversionRate: number;
}

export interface RawMaterialsResponse {
  RawMaterials: RawMaterial[];
  Groups: SetupOption[];
  Units: SetupOption[];
}

/** No Id adds a raw material; an Id updates it. Recipe CPU is worked out by the API; ConversionRate is only read when adding. */
export interface SaveRawMaterialRequest {
  Id: number | null;
  GroupId: number | null;
  UnitTypeId: number | null;
  Name: string;
  Rol: number | null;
  Cpu: number | null;
  ConversionRate: number | null;
  RecipeUnitTypeId: number | null;
}

// ---------- Raw Material Excel Upload ----------

export interface RawMaterialExcelInfo {
  /** When false every lot gets 3000-01-01 and the sheet's ExpireDate is not read. */
  TracksExpiry: boolean;
  Suppliers: SetupOption[];
  /** yyyy-MM-dd of the last upload; empty when none. */
  LastWarehouseUpload: string;
  LastKitchenUpload: string;
}

/** One sheet row, checked by the API. */
export interface ExcelStockRow {
  RowNumber: number;
  ExpireDate: string;
  ShopId: string;
  ShopName: string;
  IsKitchen: boolean;
  RawMaterialId: number;
  RawMaterialName: string;
  UnitName: string;
  RecipeUnitName: string;
  Cpu: number | null;
  Qty: number | null;
  ConversionRate: number;
  /** Qty x conversion rate, in recipe units. */
  StockQty: number;
  /** Why the row can't be posted; empty when it can. */
  Problem: string;
}

export interface ExcelReadResponse {
  Rows: ExcelStockRow[];
}

export interface ExcelStockRowRequest {
  RowNumber: number;
  ExpireDate: string;
  ShopId: string;
  RawMaterialId: number;
  Cpu: number | null;
  Qty: number | null;
}

export interface ExcelUploadResult {
  ChallanNo: string;
  RowsPosted: number;
  RowsSkipped: number;
}

// ---------- Raw Material Excel Upload: bulk Raw Material / Item Recipe / Option Recipe ----------

/** One row of the Raw Material bulk-create sheet, checked by the API. */
export interface ExcelRawMaterialRow {
  RowNumber: number;
  Name: string;
  GroupName: string;
  UnitTypeName: string;
  Cpu: number | null;
  RecipeUnitTypeName: string;
  ConversionRate: number | null;
  GroupId: number;
  UnitTypeId: number;
  RecipeUnitTypeId: number;
  Problem: string;
}

export interface ExcelRawMaterialReadResponse {
  Rows: ExcelRawMaterialRow[];
}

export interface ExcelRawMaterialRowRequest {
  RowNumber: number;
  Name: string;
  GroupName: string;
  UnitTypeName: string;
  Cpu: number | null;
  RecipeUnitTypeName: string;
  ConversionRate: number | null;
}

/** One row of the Item Recipe or Option Recipe bulk sheet. */
export interface ExcelRecipeRow {
  RowNumber: number;
  OwnerName: string;
  OwnerId: string;
  RawMaterialName: string;
  RawMaterialId: number;
  RecipeQty: number | null;
  UnitName: string;
  UnitId: number;
  Problem: string;
}

export interface ExcelRecipeReadResponse {
  Rows: ExcelRecipeRow[];
}

export interface ExcelRecipeRowRequest {
  RowNumber: number;
  OwnerName: string;
  RawMaterialName: string;
  RecipeQty: number | null;
  UnitName: string;
}

export interface ExcelBulkUploadResult {
  RowsPosted: number;
  OwnersAffected: number;
}

// ---------- Credit Card Management ----------

export interface CreditCard {
  Id: number;
  Name: string;
  BankCommission: number;
  AccBankCode: string;
  CommissionCode: string;
}

/** No Id adds a card; an Id updates it. An empty commission is saved as 0. */
export interface SaveCreditCardRequest {
  Id: number | null;
  Name: string;
  BankCommission: number | null;
  AccBankCode: string;
  CommissionCode: string;
}

// ---------- Bank Management ----------

export interface Bank {
  Id: number;
  Name: string;
  CommissionCode: string;
  BankCommission: number;
}

/** No Id adds a bank; an Id updates it. An empty rate is saved as 0. */
export interface SaveBankRequest {
  Id: number | null;
  Name: string;
  CommissionCode: string;
  BankCommission: number | null;
}

// ---------- Waiter Setup ----------

/** A waiter. The password never comes to the browser; HasPassword says whether one is stored. */
export interface Waiter {
  Id: string;
  Name: string;
  LogInName: string;
  Address: string;
  Phone: string;
  IsActive: boolean;
  IsVoidPermission: boolean;
  IsReprintPermission: boolean;
  HasPassword: boolean;
}

export interface WaitersResponse {
  Waiters: Waiter[];
  CanDelete: boolean;
}

/** No Id adds a waiter; an Id updates it. On update an empty Password keeps the stored one. */
export interface SaveWaiterRequest {
  Id: string | null;
  LogInName: string;
  Name: string;
  Address: string;
  Phone: string;
  Password: string;
  ConfirmPassword: string;
  IsActive: boolean;
  IsVoidPermission: boolean;
  IsReprintPermission: boolean;
}

// ---------- User Management ----------

export interface BackOfficeUser {
  UserId: string;
  UserName: string;
  Designation: string;
  IsAdmin: boolean;
  HasBackOfficeAccess: boolean;
  /** Active menus assigned to the user. */
  AssignedMenuCount: number;
}

/** A row of FB_UserMenu. */
export interface UserMenuRow {
  MenuId: number;
  ParentId: number | null;
  MenuName: string;
  MenuGroup: string | null;
  Route: string | null;
  Serial: number;
  IsActive: boolean;
}

export interface UserMenusResponse {
  User: BackOfficeUser;
  Menus: UserMenuRow[];
  AssignedMenuIds: number[];
}

export interface SaveUserMenusRequest {
  UserId: string;
  MenuIds: number[];
}

// ---------- Item ----------

export interface Item {
  /** Items.ID: how a row is picked. */
  Id: number;
  /** Items.Item_id, the number sales and recipes refer to. */
  ItemId: string;
  Name: string;
  /** "Item name 2" (Item_name_invoice). */
  NameInvoice: string;
  CategoryId: string;
  CategoryName: string;
  /** Department (kitchen) id; null when the stored value is not a number. */
  KitchenId: number | null;
  KitchenName: string;
  RegularPrice: number;
  HhPrice: number;
  VatPercent: number;
  SdPercent: number;
  ProfitPercent: number;
  /** 0 is "Non Brand". */
  BrandId: number;
  BrandName: string;
  PrinterName: string;
  IsDiscountApplicable: boolean;
  IsOptionsAvailable: boolean;
  IsInventory: boolean;
  IsHhApplicable: boolean;
  IsActive: boolean;
  IsPreProduction: boolean;
}

/** A category; its id is text ("C14"). */
export interface ItemCategoryOption {
  Id: string;
  Name: string;
}

export interface ItemsResponse {
  Items: Item[];
  Categories: ItemCategoryOption[];
  Kitchens: SetupOption[];
  /** "Non Brand" (0) first. */
  Brands: SetupOption[];
  /** True: the form shows the item printer and requires it. */
  ItemWisePrinter: boolean;
  PrinterNames: string[];
  CanDelete: boolean;
}

/** No Id adds an item; an Id updates it. Null HH price, VAT, SD and profit save as 0. */
export interface SaveItemRequest {
  Id: number | null;
  CategoryId: string | null;
  KitchenId: number | null;
  Name: string;
  NameInvoice: string;
  RegularPrice: number | null;
  HhPrice: number | null;
  VatPercent: number | null;
  SdPercent: number | null;
  ProfitPercent: number | null;
  BrandId: number | null;
  PrinterName: string;
  IsDiscountApplicable: boolean;
  IsOptionsAvailable: boolean;
  IsInventory: boolean;
  IsHhApplicable: boolean;
  IsActive: boolean;
  IsPreProduction: boolean;
}

// ---------- Option and Addons ----------

/** Which page; set by the route's data.kind. Also the API controller's path. */
export type OptionAddonKind = 'OptionSetup' | 'AddonsSetup';

/** An option or an add-on. Name 2, HH price and shot value are options only (empty / 0 for add-ons). */
export interface OptionAddon {
  /** OptionsID ("O001") or AddonsID ("A0001"). */
  Id: string;
  Name: string;
  NameInvoice: string;
  Price: number;
  HhPrice: number;
  ShotValue: number;
  KitchenId: number | null;
  KitchenName: string;
  VatPercent: number;
  SdPercent: number;
  ProfitPercent: number;
  IsInventory: boolean;
}

export interface OptionAddonsResponse {
  Rows: OptionAddon[];
  Kitchens: SetupOption[];
  CanDelete: boolean;
}

/** No Id adds; an Id updates. Null HH price, shot value, VAT, SD and profit save as 0. */
export interface SaveOptionAddonRequest {
  Id: string | null;
  Name: string;
  NameInvoice: string;
  KitchenId: number | null;
  Price: number | null;
  HhPrice: number | null;
  ShotValue: number | null;
  VatPercent: number | null;
  SdPercent: number | null;
  ProfitPercent: number | null;
  IsInventory: boolean;
}

// ---------- Recipe Management ----------

/** Which recipe the page edits; set by the route's data.kind. Also the API controller's path. */
export type RecipeKind = 'ItemRecipe' | 'OptionRecipe' | 'AddonsRecipe';

/** An item, option or add-on a recipe can be made for. */
export interface RecipeOwner {
  Id: string;
  Name: string;
  /** Items only. */
  CategoryId: string | null;
  RegularPrice: number;
  /** Null for add-ons. */
  HhPrice: number | null;
  ProfitPercent: number;
}

export interface RecipeRawMaterial {
  Id: number;
  Name: string;
  GroupId: number;
  UnitId: number;
  UnitName: string;
  /** Cost of one recipe unit. */
  RecipeCpu: number;
}

export interface RecipeSetupResponse {
  Owners: RecipeOwner[];
  /** Items only. */
  Categories: ItemCategoryOption[];
  Groups: SetupOption[];
  RawMaterials: RecipeRawMaterial[];
}

export interface RecipeLine {
  RawMaterialId: number;
  RawMaterialName: string;
  GroupId: number;
  RecipeQty: number;
  UnitId: number | null;
  UnitName: string;
  RecipeCpu: number;
}

export interface Recipe {
  OwnerId: string;
  StandardQty: number;
  OtherCost: number;
  OtherCostPercent: number;
  Lines: RecipeLine[];
}

/** The whole recipe: the lines sent replace the saved ones. Null other cost and percent save as 0. */
export interface SaveRecipeRequest {
  OwnerId: string;
  StandardQty: number | null;
  OtherCost: number | null;
  OtherCostPercent: number | null;
  Lines: { RawMaterialId: number; RecipeQty: number }[];
}

// ---------- Kitchen raw-material operations ----------

export interface KitchenLookup {
  Id: number;
  Name: string;
}

export interface KitchenRawMaterialLookup {
  Id: number;
  Name: string;
  UnitId: number;
  UnitName: string;
  ConversionRate: number;
  Cpu: number;
  BalanceQty: number;
}

export interface KitchenOperationData {
  Kitchens: KitchenLookup[];
  RawMaterials: KitchenRawMaterialLookup[];
}

export interface PostKitchenIssueRequest {
  KitchenId: number;
  IssueDate: string;
  Remarks: string;
  Lines: { RawMaterialId: number; Qty: number }[];
}

export interface PendingKitchenIssue {
  ChallanNo: string;
  Ref: string;
  KitchenId: number;
  KitchenName: string;
  IssueDate: string;
}

export interface PendingKitchenIssueLine {
  Id: number;
  RawMaterialId: number;
  RawMaterialName: string;
  UnitId: number;
  UnitName: string;
  Cpu: number;
  ExpireDate: string;
  IssueQty: number;
  ReceivedQty: number;
}

export interface ReceiveKitchenChallanRequest {
  ChallanNo: string;
  ReceivedDate: string;
  Remarks: string;
  Lines: PendingKitchenIssueLine[];
}

export interface PostKitchenReturnRequest {
  KitchenId: number;
  ReturnDate: string;
  Remarks: string;
  Lines: { RawMaterialId: number; Qty: number }[];
}
