// Shapes of the FrontOffice API (ClubManagement.Models.FrontOffice). Property names are PascalCase, as the API sends them.

/** Result wrapper the API uses for actions (Result / Result<T>). */
export interface ApiResponse<T = unknown> {
  Data?: T;
  Succeeded: boolean;
  HasError: boolean;
  Messages: string[];
}

export interface AreaDto {
  AreaId: number;
  AreaName: string;
}

export interface ServiceTypeDto {
  Id: number;
  ServiceName: string;
  ServiceChargePercent: number;
}

export interface AreaSelectionResponse {
  WaiterName: string;
  CanReprint: boolean;
  Areas: AreaDto[];
  ServiceTypes: ServiceTypeDto[];
}

export interface TableDto {
  TableId: number;
  TableName: string;
  NoOfChair: number;
  Booked: number;
  Free: number;
}

export interface ChairDto {
  ChairId: number;
  ChairName: string;
  IsBooked: boolean;
}

export interface MemberDto {
  PrvCusID: string;
  CardNo: string;
  MembershipNo: string;
  CusName: string;
  CusCategory: string;
  Balance: number;
  CreditLimit: number;
  TodaysSale: number;
  HasPhoto: boolean;
}

export interface KitchenDto {
  Id: number;
  Name: string;
}

export interface MenuCategory {
  CategoryId: string;
  CategoryName: string;
  HasImage: boolean;
}

export interface MenuItem {
  ItemId: string;
  CategoryId: string;
  ItemName: string;
  RegularPrice: number;
  HappyHourPrice: number;
  HappyHourApplicable: boolean;
  OptionsPriced: boolean;
  HasOptions: boolean;
  VatPercent: number;
  SdPercent: number;
  HasImage: boolean;
}

export interface MenuOptionGroup {
  ItemId: string;
  GroupName: string;
  MinOption: number;
  MaxOption: number;
  OptionIds: string[];
}

export interface MenuOption {
  OptionsId: string;
  OptionsName: string;
  RegularPrice: number;
  HappyHourPrice: number;
  Vat: number;
  Sd: number;
}

export interface MenuAddon {
  AddonsId: string;
  AddonsName: string;
  Price: number;
  Vat: number;
  Sd: number;
}

export interface CookInstructionDto {
  Id: number;
  Instruction: string;
}

export interface MenuResponse {
  Categories: MenuCategory[];
  Items: MenuItem[];
  OptionGroups: MenuOptionGroup[];
  Options: MenuOption[];
  Addons: MenuAddon[];
  Instructions: CookInstructionDto[];
  Kitchens: KitchenDto[];
  /** "HH:mm:ss" */
  HappyHourStart: string;
  HappyHourEnd: string;
  ComplimentaryCategoryId: string;
  ServiceChargePercent: number;
  GlobalServiceChargePercent: number;
  ServerTime: string;
}

export interface OrderOptionRequest {
  OptionsId: string;
  GroupName: string;
  Qty: number;
}

export interface OrderAddonRequest {
  AddonsId: string;
  Qty: number;
}

export interface OpenItemRequest {
  Name: string;
  Price: number;
  Cpu: number;
  ServiceChargePercent: number;
  Department: number;
}

export interface OrderLineRequest {
  ItemId: string;
  Qty: number;
  Options: OrderOptionRequest[];
  Addons: OrderAddonRequest[];
  InstructionIds: number[];
  InstructionText: string | null;
  Priority: string | null;
  OptionsEdited: boolean;
  OpenItem: OpenItemRequest | null;
}

export interface OrderRequest {
  AreaId: number;
  ServiceChargeId: number;
  TableId: number;
  ChairIds: number[];
  PrvCusID: string;
  CounterId: string;
  Lines: OrderLineRequest[];
}

export interface SubmitOrderRequest extends OrderRequest {
  Pin: string;
  PrintInvoice: boolean;
}

export interface ValidateOrderResponse {
  CanSubmit: boolean;
  NeedsAttendance: boolean;
  Message: string;
}

export interface SubmitOrderResponse {
  Invoice: string;
  OrderNo: string;
  NetAmount: number;
}

export interface VoidLineDto {
  ItemId: string;
  ItemSl: number;
  OptionsId: string;
  AddonsId: string;
  ItemName: string;
  Rpu: number;
  SQty: number;
  RQty: number;
  ServiceCharge: number;
  ScAmt: number;
}

export interface VoidReasonDto {
  Id: number;
  Reason: string;
}

export interface VoidInvoiceResponse {
  Invoice: string;
  MemberName: string;
  CardMembership: string;
  Lines: VoidLineDto[];
  Reasons: VoidReasonDto[];
}

export interface VoidLineRequest {
  ItemId: string;
  ItemSl: number;
  AddonsId: string;
  VoidQty: number;
}

export interface VoidRequest {
  Invoice: string;
  Reason: string;
  Lines: VoidLineRequest[];
  AuthUserName: string;
  AuthPassword: string;
}

export interface VoidResponse {
  CreditInvoice: string;
}

export interface ReprintSearchItem {
  Invoice: string;
  Label: string;
}

/** Same values as the API's ReprintType enum. */
export enum ReprintType {
  Both = 0,
  Invoice = 1,
  Kot = 2,
}
