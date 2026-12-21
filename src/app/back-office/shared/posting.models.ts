// ---------- Member Topup (legacy frmCustomerTopUp) ----------

export interface MemberTopupInit {
  PaymentTypes: string[];
  Cards: string[];
  Banks: string[];
  /** Unpaid invoices are listed and can be marked paid by the topup (legacy WithInvoice setting). */
  WithInvoice: boolean;
  /** A second confirmation is asked above this amount. */
  ConfirmAbove: number;
}

export interface TopupMemberMatch {
  PrvCusId: string;
  CusName: string;
  CusCategory: string;
  ClubName: string;
  CardNo: string;
  MembershipNo: string;
  Phone: string;
  IsActive: boolean;
}

export interface TopupMemberSearch {
  /** The number searched, after the legacy padding to 5 digits. */
  Searched: string;
  Members: TopupMemberMatch[];
}

export interface TopupUnpaidInvoice {
  Invoice: string;
  Area: string;
  NetAmt: number;
  SaleDT: string;
}

export interface TopupMemberDetail extends TopupMemberMatch {
  Balance: number;
  /** data: URL of the member photo, or null. */
  Photo: string | null;
  UnpaidInvoices: TopupUnpaidInvoice[];
}

export interface SaveMemberTopupRequest {
  PrvCusId: string;
  Amount: number;
  PayType: string;
  BankCardName: string;
  ChequeCardNo: string;
  Notes: string;
  Invoices: string[];
}

export interface TopupReceipt {
  TopupId: string;
  PrvCusId: string;
  CusName: string;
  ClubName: string;
  CardNo: string;
  MembershipNo: string;
  Phone: string;
  Amount: number;
  PayType: string;
  BankCreditCardName: string;
  ChequeCardNo: string;
  Description: string;
  DatesTime: string;
  UpdateBy: string;
  CurrentBalance: number;
  ServiceChargeAmount: number;
}

// ---------- Day Close & SOROL posting (legacy frmSorolBookPosting) ----------

export interface DayCloseAmounts {
  Purchase: number;
  PurchaseReturn: number;
  Damage: number;
  Cogs: number;
  InventoryWriteOn: number;
  InventoryWriteOff: number;
  RestaurantSales: number;
  RestaurantVat: number;
  BakerySales: number;
  BakeryVat: number;
  BeverageSales: number;
  BeverageVat: number;
  TotalSales: number;
  TotalSalesVat: number;
  Subscription: number;
  VenueBooking: number;
  VenueRefund: number;
  VenueVat: number;
  EventTicket: number;
  EventRefund: number;
  EventVat: number;
  ServiceSale: number;
  ServiceRefund: number;
  ServiceVat: number;
  TopUp: number;
}

export interface DayCloseJournalSummary {
  TransectionType: string;
  Vouchers: number;
  Debit: number;
  Credit: number;
  /** Vouchers whose debit and credit differ. */
  Unbalanced: number;
}

export interface DayCloseLoad {
  Date: string;
  ServerDate: string;
  LastClosedDate: string | null;
  IsClosed: boolean;
  /** False while Sorol:ApiBaseUrl is empty on the server. */
  PostingConfigured: boolean;
  Amounts: DayCloseAmounts;
  Journals: DayCloseJournalSummary[];
  Notes: string[];
}
