// Global Setup pages: Area, Table, Comments, Service Charge, Void Reason, QB Accounts
// (ClubManagement.Models.BackOffice.GlobalSetupModels).

// ---------- Area Setup ----------

export interface AreaSetup {
  Id: number;
  Name: string;
  PrinterName: string;
  TableCount: number;
}

export interface AreasResponse {
  Areas: AreaSetup[];
  PrinterNames: string[];
  CanDelete: boolean;
}

export interface SaveAreaRequest {
  Id: number | null;
  Name: string;
  PrinterName: string;
}

// ---------- Table Setup ----------

export interface DiningTable {
  Id: number;
  AreaId: number;
  AreaName: string;
  Name: string;
  NoOfChair: number;
  /** Chairs booked right now; the chair count can't change and the table can't be deleted while any are. */
  BookedChairs: number;
}

export interface AreaOption {
  Id: number;
  Name: string;
}

export interface DiningTablesResponse {
  Tables: DiningTable[];
  Areas: AreaOption[];
  CanDelete: boolean;
}

export interface SaveDiningTableRequest {
  Id: number | null;
  AreaId: number;
  Name: string;
  NoOfChair: number | null;
}

// ---------- Comments Setup / Void Reason (one text per row) ----------

export interface TextSetupRow {
  Id: number;
  Text: string;
}

export interface CommentsResponse {
  Comments: { Id: number; Instruction: string }[];
  CanDelete: boolean;
}

export interface VoidReasonsResponse {
  Reasons: { Id: number; Reason: string }[];
  CanDelete: boolean;
}

// ---------- Service Charge ----------

export interface ServiceChargeSetup {
  Id: number;
  Name: string;
  ChargePercent: number;
  VatPercent: number;
}

export interface ServiceChargesResponse {
  ServiceCharges: ServiceChargeSetup[];
  CanDelete: boolean;
}

export interface SaveServiceChargeRequest {
  Id: number | null;
  Name: string;
  ChargePercent: number | null;
  VatPercent: number | null;
}

// ---------- QB Accounts Setup ----------

/** AccountsSystem: 0 = QuickBooks (QBAccounts), 1 = SOROL (SorolAccounts). */
export type AccountsSystem = 0 | 1;

export interface AccountField {
  Key: string;
  Label: string;
  Code: string;
  Title: string;
}

export interface AccountGroup {
  Name: string;
  Accounts: AccountField[];
}

export interface AccountsSetupResponse {
  System: AccountsSystem;
  Groups: AccountGroup[];
  CodeMax: number;
  TitleMax: number;
}

export interface SaveAccountsRequest {
  System: AccountsSystem;
  Accounts: { Key: string; Code: string; Title: string }[];
}
