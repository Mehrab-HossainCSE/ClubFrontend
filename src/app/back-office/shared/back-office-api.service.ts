import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AppConfig } from '../../core/services/app-config';
import {
  BackOfficeResult,
  BackOfficeUser,
  Bank,
  CompanyInfo,
  Counter,
  CountersResponse,
  CreditCard,
  Kitchen,
  KitchensResponse,
  MenuSyncResponse,
  MyMenu,
  PrinterSetupResponse,
  Item,
  ItemsResponse,
  MemberCategory,
  SaveMemberCategoryRequest,
  Member,
  MemberTopup,
  MemberTopupPayTypeRequest,
  MembersResponse,
  ChangeMemberPinRequest,
  SaveMemberRequest,
  SetupOption,
  OptionAddon,
  OptionAddonKind,
  OptionAddonsResponse,
  SaveOptionAddonRequest,
  Recipe,
  RecipeKind,
  RecipeSetupResponse,
  ExcelBulkUploadResult,
  ExcelReadResponse,
  ExcelRawMaterialReadResponse,
  ExcelRawMaterialRowRequest,
  ExcelRecipeReadResponse,
  ExcelRecipeRowRequest,
  ExcelStockRowRequest,
  ExcelUploadResult,
  RawMaterial,
  RawMaterialExcelInfo,
  RawMaterialPurchaseOrderData,
  RawMaterialRequisitionData,
  RequisitionApprovalData,
  ReceivingData,
  UnreceivedPurchaseOrderLine,
  StockOperationData,
  ChallanReturnData,
  PreparationItemData,
  PreparationItemPreview,
  PreparationDonationData,
  PreparationDonationRequest,
  StockReconciliationData,
  StockReconciliationLot,
  StockReconciliationHistory,
  NonSaleableInventoryOperationData,
  NonSaleableInventoryHistory,
  RawMaterialGroup,
  RawMaterialsResponse,
  SaveBankRequest,
  SaveRawMaterialGroupRequest,
  SaveItemRequest,
  SaveRecipeRequest,
  SaveRawMaterialRequest,
  SaveCounterRequest,
  SaveCreditCardRequest,
  SaveKitchenRequest,
  SavePrinterSetupRequest,
  SaveSupplierLookupRequest,
  SaveSupplierRequest,
  SaveUnitTypeRequest,
  SaveUserMenusRequest,
  SaveWaiterRequest,
  SoftwareConfiguration,
  Supplier,
  SupplierLookup,
  SuppliersResponse,
  UnitType,
  UserMenusResponse,
  VatSetup,
  Waiter,
  WaitersResponse,
  KitchenOperationData,
  PendingKitchenIssue,
  PendingKitchenIssueLine,
  PostKitchenIssueRequest,
  ReceiveKitchenChallanRequest,
  PostKitchenReturnRequest,
} from './back-office.models';

/** Calls the Back Office API. Failures arrive as HttpErrorResponse; read them with apiErrorMessage(). */
@Injectable({ providedIn: 'root' })
export class BackOfficeApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = AppConfig.apiUrl;

  getPreparationItemData(): Observable<PreparationItemData> { return this.http.get<PreparationItemData>(`${this.apiUrl}PreparationItem/Data`); }
  previewPreparationItem(itemId: number, batchQty: number): Observable<BackOfficeResult<PreparationItemPreview>> { return this.http.get<BackOfficeResult<PreparationItemPreview>>(`${this.apiUrl}PreparationItem/Preview`, { params: { itemId, batchQty } }); }
  savePreparationItem(request: { ItemId: number; BatchQty: number; ExpiryDate: string; Remarks: string; RequisitionCode: number | null }): Observable<BackOfficeResult<{ BatchNo: string }>> { return this.http.post<BackOfficeResult<{ BatchNo: string }>>(`${this.apiUrl}PreparationItem/Save`, request); }
  getPreparationDonationData(): Observable<PreparationDonationData> { return this.http.get<PreparationDonationData>(`${this.apiUrl}PreparationItemDonation/Data`); }
  savePreparationDonations(request: { Remarks: string; Donations: PreparationDonationRequest[] }): Observable<BackOfficeResult> { return this.http.post<BackOfficeResult>(`${this.apiUrl}PreparationItemDonation/Save`, request); }
  getStockReconciliationData(): Observable<StockReconciliationData> { return this.http.get<StockReconciliationData>(`${this.apiUrl}StockReconciliation/Data`); }
  getStockReconciliationLots(shopId: number, groupId: number, rawMaterialId: number): Observable<StockReconciliationLot[]> { return this.http.get<StockReconciliationLot[]>(`${this.apiUrl}StockReconciliation/Lots`, { params: { shopId, groupId, rawMaterialId } }); }
  saveStockReconciliation(request: { ShopId: number; AuthorizationPassword: string; Lines: { RawMaterialId: number; ExpireDate: string; StockQty: number; PhysicalQty: number }[] }): Observable<BackOfficeResult<{ StockReconciliationNo: string }>> { return this.http.post<BackOfficeResult<{ StockReconciliationNo: string }>>(`${this.apiUrl}StockReconciliation/Save`, request); }
  getStockReconciliationHistory(fromDate: string, toDate: string): Observable<StockReconciliationHistory[]> { return this.http.get<StockReconciliationHistory[]>(`${this.apiUrl}StockReconciliation/History`, { params: { fromDate, toDate } }); }
  getStockReconciliationReport(no: string): Observable<StockReconciliationLot[]> { return this.http.get<StockReconciliationLot[]>(`${this.apiUrl}StockReconciliation/Report`, { params: { reconciliationNo: no } }); }
  getNonSaleableInventoryOperation(damage: boolean): Observable<NonSaleableInventoryOperationData> { const controller = damage ? 'NonSaleableInventoryDamage' : 'NonSaleableInventoryPurchase'; return this.http.get<NonSaleableInventoryOperationData>(`${this.apiUrl}${controller}/Data`); }
  postNonSaleableInventoryOperation(damage: boolean, request: { Remarks: string; Lines: { ItemId: number; Quantity: number; CostValue: number }[] }): Observable<BackOfficeResult<{ ChallanNo: string }>> { const controller = damage ? 'NonSaleableInventoryDamage' : 'NonSaleableInventoryPurchase'; return this.http.post<BackOfficeResult<{ ChallanNo: string }>>(`${this.apiUrl}${controller}/Post`, request); }
  getNonSaleableInventoryHistory(damage: boolean, fromDate: string, toDate: string): Observable<NonSaleableInventoryHistory[]> { const controller = damage ? 'NonSaleableInventoryDamage' : 'NonSaleableInventoryPurchase'; return this.http.get<NonSaleableInventoryHistory[]>(`${this.apiUrl}${controller}/History`, { params: { fromDate, toDate } }); }

  getRawMaterialPurchaseOrder(): Observable<RawMaterialPurchaseOrderData> {
    return this.http.get<RawMaterialPurchaseOrderData>(`${this.apiUrl}RawMaterialPurchaseOrder/Data`);
  }
  addRawMaterialPurchaseOrderLine(request: { SupplierId: number; RawMaterialId: number; AppCost: number; OrderQty: number }): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}RawMaterialPurchaseOrder/AddLine`, request);
  }
  removeRawMaterialPurchaseOrderLine(rawMaterialId: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}RawMaterialPurchaseOrder/RemoveLine?rawMaterialId=${rawMaterialId}`, {});
  }
  loadApprovedPurchaseRequisition(request: { SupplierId: number; RequisitionNo: string }): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}RawMaterialPurchaseOrder/LoadRequisition`, request);
  }
  postRawMaterialPurchaseOrder(request: { SupplierId: number; PoDate: string; DeliveryDate: string; Remarks: string; RequisitionNo: string }): Observable<BackOfficeResult<string>> {
    return this.http.post<BackOfficeResult<string>>(`${this.apiUrl}RawMaterialPurchaseOrder/Post`, request);
  }
  getRawMaterialRequisition(): Observable<RawMaterialRequisitionData> {
    return this.http.get<RawMaterialRequisitionData>(`${this.apiUrl}RawMaterialRequisition/Data`);
  }
  addRawMaterialRequisitionLine(request: { SupplierId: number; RawMaterialId: number; AppCost: number; OrderQty: number }): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}RawMaterialRequisition/AddLine`, request);
  }
  removeRawMaterialRequisitionLine(rawMaterialId: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}RawMaterialRequisition/RemoveLine?rawMaterialId=${rawMaterialId}`, {});
  }
  postRawMaterialRequisition(request: { SupplierId: number; PoDate: string; DeliveryDate: string; Remarks: string }): Observable<BackOfficeResult<string>> {
    return this.http.post<BackOfficeResult<string>>(`${this.apiUrl}RawMaterialRequisition/Post`, request);
  }
  getRequisitionApprovals(poNo?: string): Observable<RequisitionApprovalData> {
    const suffix = poNo ? `?poNo=${encodeURIComponent(poNo)}` : '';
    return this.http.get<RequisitionApprovalData>(`${this.apiUrl}RawMaterialRequisitionApproval/Data${suffix}`);
  }
  approveRawMaterialRequisition(request: { PoNo: string; Remarks: string; Lines: { RawMaterialId: number; AppCost: number; ApprovedQty: number }[] }): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}RawMaterialRequisitionApproval/Approve`, request);
  }
  getRawMaterialReceiving(): Observable<ReceivingData> { return this.http.get<ReceivingData>(`${this.apiUrl}RawMaterialReceiving/Data`); }
  getUnreceivedPurchaseOrderLines(poNo: string): Observable<UnreceivedPurchaseOrderLine[]> { return this.http.get<UnreceivedPurchaseOrderLine[]>(`${this.apiUrl}RawMaterialReceiving/Lines?poNo=${encodeURIComponent(poNo)}`); }
  postRawMaterialReceiving(request: { PoNo: string; ChallanReference: string; Remarks: string; Lines: { RawMaterialId: number; Qty: number; BonusQty: number; Cpu: number; ExpireDate: string }[] }): Observable<BackOfficeResult<string>> { return this.http.post<BackOfficeResult<string>>(`${this.apiUrl}RawMaterialReceiving/Post`, request); }
  getRawMaterialReturnData(): Observable<StockOperationData> { return this.http.get<StockOperationData>(`${this.apiUrl}RawMaterialReturn/Data`); }
  postRawMaterialReturn(request: { SupplierId: number; OperationDate: string; Remarks: string; Lines: { RawMaterialId: number; ExpireDate: string; Qty: number }[] }): Observable<BackOfficeResult<string>> { return this.http.post<BackOfficeResult<string>>(`${this.apiUrl}RawMaterialReturn/Post`, request); }
  getRawMaterialDamageData(): Observable<StockOperationData> { return this.http.get<StockOperationData>(`${this.apiUrl}RawMaterialDamageLost/Data`); }
  postRawMaterialDamage(request: { SupplierId: number; OperationDate: string; Remarks: string; Lines: { RawMaterialId: number; ExpireDate: string; Qty: number }[] }): Observable<BackOfficeResult<string>> { return this.http.post<BackOfficeResult<string>>(`${this.apiUrl}RawMaterialDamageLost/Post`, request); }
  getChallanReturns(supplierId?: number): Observable<ChallanReturnData> { const suffix = supplierId ? `?supplierId=${supplierId}` : ''; return this.http.get<ChallanReturnData>(`${this.apiUrl}RawMaterialReturnChallanWise/Data${suffix}`); }
  postChallanReturn(request: { ChallanNo: string; Remarks: string }): Observable<BackOfficeResult<string>> { return this.http.post<BackOfficeResult<string>>(`${this.apiUrl}RawMaterialReturnChallanWise/Post`, request); }

  getKitchenIssueData(): Observable<KitchenOperationData> {
    return this.http.get<KitchenOperationData>(`${this.apiUrl}IssueToKitchen/Data`);
  }
  postKitchenIssue(request: PostKitchenIssueRequest): Observable<BackOfficeResult<string>> {
    return this.http.post<BackOfficeResult<string>>(`${this.apiUrl}IssueToKitchen/Post`, request);
  }
  getPendingKitchenIssues(): Observable<PendingKitchenIssue[]> {
    return this.http.get<PendingKitchenIssue[]>(`${this.apiUrl}ReceiveInKitchen/Pending`);
  }
  getPendingKitchenIssueLines(challanNo: string): Observable<PendingKitchenIssueLine[]> {
    return this.http.get<PendingKitchenIssueLine[]>(`${this.apiUrl}ReceiveInKitchen/Lines`, { params: { challanNo } });
  }
  postReceiveKitchenChallan(request: ReceiveKitchenChallanRequest): Observable<BackOfficeResult<string>> {
    return this.http.post<BackOfficeResult<string>>(`${this.apiUrl}ReceiveInKitchen/Post`, request);
  }
  getKitchenReturnData(): Observable<KitchenOperationData> {
    return this.http.get<KitchenOperationData>(`${this.apiUrl}KitchenReturn/Data`);
  }
  postKitchenReturn(request: PostKitchenReturnRequest): Observable<BackOfficeResult<string>> {
    return this.http.post<BackOfficeResult<string>>(`${this.apiUrl}KitchenReturn/Post`, request);
  }

  getMyMenus(): Observable<MyMenu[]> {
    return this.http.get<MyMenu[]>(`${this.apiUrl}BackOffice/MyMenus`);
  }

  // ---------- Company Setup ----------

  getCompany(): Observable<CompanyInfo> {
    return this.http.get<CompanyInfo>(`${this.apiUrl}CompanySetup/Company`);
  }

  saveCompany(company: CompanyInfo): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}CompanySetup/SaveCompany`, company);
  }

  uploadCompanyLogo(file: File): Observable<BackOfficeResult<string>> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<BackOfficeResult<string>>(`${this.apiUrl}CompanySetup/UploadLogo`, body);
  }

  /** Clears CompanyInfo.ImageUrl and deletes the logo file on the server. */
  removeCompanyLogo(): Observable<BackOfficeResult<string>> {
    return this.http.post<BackOfficeResult<string>>(`${this.apiUrl}CompanySetup/RemoveLogo`, {});
  }

  /** The code menus compared with FB_UserMenu; writes nothing. */
  getMenuSync(): Observable<BackOfficeResult<MenuSyncResponse>> {
    return this.http.get<BackOfficeResult<MenuSyncResponse>>(`${this.apiUrl}CompanySetup/MenuSync`);
  }

  runMenuSync(): Observable<BackOfficeResult<MenuSyncResponse>> {
    return this.http.post<BackOfficeResult<MenuSyncResponse>>(`${this.apiUrl}CompanySetup/RunMenuSync`, {});
  }

  // ---------- Software Configuration ----------

  getSoftwareConfiguration(): Observable<SoftwareConfiguration> {
    return this.http.get<SoftwareConfiguration>(`${this.apiUrl}SoftwareConfiguration/Configuration`);
  }

  saveSoftwareConfiguration(configuration: SoftwareConfiguration): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}SoftwareConfiguration/Save`, configuration);
  }

  // ---------- Counter Management ----------

  getCounters(): Observable<CountersResponse> {
    return this.http.get<CountersResponse>(`${this.apiUrl}CounterManagement/Counters`);
  }

  saveCounter(request: SaveCounterRequest): Observable<BackOfficeResult<Counter>> {
    return this.http.post<BackOfficeResult<Counter>>(`${this.apiUrl}CounterManagement/Save`, request);
  }

  // ---------- Kitchen Management ----------

  getKitchens(): Observable<KitchensResponse> {
    return this.http.get<KitchensResponse>(`${this.apiUrl}KitchenManagement/Kitchens`);
  }

  saveKitchen(request: SaveKitchenRequest): Observable<BackOfficeResult<Kitchen>> {
    return this.http.post<BackOfficeResult<Kitchen>>(`${this.apiUrl}KitchenManagement/Save`, request);
  }

  deleteKitchen(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}KitchenManagement/Delete`, { Id: id });
  }

  // ---------- VAT Setup ----------

  getVatSetup(): Observable<VatSetup> {
    return this.http.get<VatSetup>(`${this.apiUrl}VatSetup/Vat`);
  }

  saveVatSetup(request: VatSetup): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}VatSetup/Save`, request);
  }

  // ---------- Printer Setup ----------

  getPrinterSetup(): Observable<PrinterSetupResponse> {
    return this.http.get<PrinterSetupResponse>(`${this.apiUrl}PrinterSetup/Areas`);
  }

  savePrinterSetup(request: SavePrinterSetupRequest): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}PrinterSetup/Save`, request);
  }

  // ---------- Unit Type ----------

  getUnitTypes(): Observable<UnitType[]> {
    return this.http.get<UnitType[]>(`${this.apiUrl}UnitType/Units`);
  }

  saveUnitType(request: SaveUnitTypeRequest): Observable<BackOfficeResult<UnitType>> {
    return this.http.post<BackOfficeResult<UnitType>>(`${this.apiUrl}UnitType/Save`, request);
  }

  deleteUnitType(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}UnitType/Delete`, { Id: id });
  }

  // ---------- Member Category ----------

  getMemberCategories(): Observable<MemberCategory[]> {
    return this.http.get<MemberCategory[]>(`${this.apiUrl}MemberCategory/Categories`);
  }

  saveMemberCategory(request: SaveMemberCategoryRequest): Observable<BackOfficeResult<MemberCategory>> {
    return this.http.post<BackOfficeResult<MemberCategory>>(`${this.apiUrl}MemberCategory/Save`, request);
  }

  deleteMemberCategory(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}MemberCategory/Delete`, { Id: id });
  }

  // ---------- Member ----------

  getMembers(): Observable<MembersResponse> {
    return this.http.get<MembersResponse>(`${this.apiUrl}Member/Members`);
  }

  saveMember(request: SaveMemberRequest): Observable<BackOfficeResult<Member>> {
    return this.http.post<BackOfficeResult<Member>>(`${this.apiUrl}Member/Save`, request);
  }

  getMemberPaymentTypes(): Observable<SetupOption[]> {
    return this.http.get<SetupOption[]>(`${this.apiUrl}MemberTopup/PaymentTypes`);
  }

  getMemberTopups(memberId: string, card: string, from: string, to: string): Observable<MemberTopup[]> {
    return this.http.get<MemberTopup[]>(`${this.apiUrl}MemberTopupPayType/Topups`, {
      params: { memberId, card, from, to },
    });
  }

  updateMemberTopupPayType(request: MemberTopupPayTypeRequest): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}MemberTopupPayType/Update`, request);
  }

  changeMemberPin(request: ChangeMemberPinRequest): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}MemberPin/Change`, request);
  }

  // ---------- Credit Card Management ----------

  getCreditCards(): Observable<CreditCard[]> {
    return this.http.get<CreditCard[]>(`${this.apiUrl}CreditCardManagement/Cards`);
  }

  saveCreditCard(request: SaveCreditCardRequest): Observable<BackOfficeResult<CreditCard>> {
    return this.http.post<BackOfficeResult<CreditCard>>(`${this.apiUrl}CreditCardManagement/Save`, request);
  }

  // ---------- Bank Management ----------

  getBanks(): Observable<Bank[]> {
    return this.http.get<Bank[]>(`${this.apiUrl}BankManagement/Banks`);
  }

  saveBank(request: SaveBankRequest): Observable<BackOfficeResult<Bank>> {
    return this.http.post<BackOfficeResult<Bank>>(`${this.apiUrl}BankManagement/Save`, request);
  }

  // ---------- Waiter Setup ----------

  getWaiters(): Observable<WaitersResponse> {
    return this.http.get<WaitersResponse>(`${this.apiUrl}WaiterSetup/Waiters`);
  }

  saveWaiter(request: SaveWaiterRequest): Observable<BackOfficeResult<Waiter>> {
    return this.http.post<BackOfficeResult<Waiter>>(`${this.apiUrl}WaiterSetup/Save`, request);
  }

  deleteWaiter(id: string): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}WaiterSetup/Delete`, { Id: id });
  }

  // ---------- Supplier Type ----------

  getSupplierTypes(): Observable<SupplierLookup[]> {
    return this.http.get<SupplierLookup[]>(`${this.apiUrl}SupplierType/Types`);
  }

  saveSupplierType(request: SaveSupplierLookupRequest): Observable<BackOfficeResult<SupplierLookup>> {
    return this.http.post<BackOfficeResult<SupplierLookup>>(`${this.apiUrl}SupplierType/Save`, request);
  }

  deleteSupplierType(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}SupplierType/Delete`, { Id: id });
  }

  // ---------- Supplier Payment Type ----------

  getSupplierPaymentTypes(): Observable<SupplierLookup[]> {
    return this.http.get<SupplierLookup[]>(`${this.apiUrl}SupplierPaymentType/Types`);
  }

  saveSupplierPaymentType(request: SaveSupplierLookupRequest): Observable<BackOfficeResult<SupplierLookup>> {
    return this.http.post<BackOfficeResult<SupplierLookup>>(`${this.apiUrl}SupplierPaymentType/Save`, request);
  }

  deleteSupplierPaymentType(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}SupplierPaymentType/Delete`, { Id: id });
  }

  // ---------- Supplier Management ----------

  getSuppliers(): Observable<SuppliersResponse> {
    return this.http.get<SuppliersResponse>(`${this.apiUrl}SupplierManagement/Suppliers`);
  }

  saveSupplier(request: SaveSupplierRequest): Observable<BackOfficeResult<Supplier>> {
    return this.http.post<BackOfficeResult<Supplier>>(`${this.apiUrl}SupplierManagement/Save`, request);
  }

  deleteSupplier(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}SupplierManagement/Delete`, { Id: id });
  }

  // ---------- Raw Material Group ----------

  getRawMaterialGroups(): Observable<RawMaterialGroup[]> {
    return this.http.get<RawMaterialGroup[]>(`${this.apiUrl}RawMaterialGroup/Groups`);
  }

  saveRawMaterialGroup(request: SaveRawMaterialGroupRequest): Observable<BackOfficeResult<RawMaterialGroup>> {
    return this.http.post<BackOfficeResult<RawMaterialGroup>>(`${this.apiUrl}RawMaterialGroup/Save`, request);
  }

  deleteRawMaterialGroup(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}RawMaterialGroup/Delete`, { Id: id });
  }

  // ---------- Raw Material ----------

  getRawMaterials(): Observable<RawMaterialsResponse> {
    return this.http.get<RawMaterialsResponse>(`${this.apiUrl}RawMaterial/RawMaterials`);
  }

  saveRawMaterial(request: SaveRawMaterialRequest): Observable<BackOfficeResult<RawMaterial>> {
    return this.http.post<BackOfficeResult<RawMaterial>>(`${this.apiUrl}RawMaterial/Save`, request);
  }

  deleteRawMaterial(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}RawMaterial/Delete`, { Id: id });
  }

  // ---------- Raw Material Excel Upload ----------

  getRawMaterialExcelInfo(): Observable<RawMaterialExcelInfo> {
    return this.http.get<RawMaterialExcelInfo>(`${this.apiUrl}RawMaterialExcelUpload/Info`);
  }

  /** The sheet to fill in (.xlsx). */
  downloadRawMaterialExcelTemplate(): Observable<Blob> {
    return this.http.get(`${this.apiUrl}RawMaterialExcelUpload/Template`, { responseType: 'blob' });
  }

  /** Reads and checks a filled sheet; nothing is saved. */
  readRawMaterialExcel(file: File): Observable<BackOfficeResult<ExcelReadResponse>> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.post<BackOfficeResult<ExcelReadResponse>>(`${this.apiUrl}RawMaterialExcelUpload/Read`, body);
  }

  postRawMaterialExcelWarehouse(supplierId: number, rows: ExcelStockRowRequest[]): Observable<BackOfficeResult<ExcelUploadResult>> {
    return this.http.post<BackOfficeResult<ExcelUploadResult>>(`${this.apiUrl}RawMaterialExcelUpload/Warehouse`, {
      SupplierId: supplierId,
      Rows: rows,
    });
  }

  postRawMaterialExcelKitchen(rows: ExcelStockRowRequest[]): Observable<BackOfficeResult<ExcelUploadResult>> {
    return this.http.post<BackOfficeResult<ExcelUploadResult>>(`${this.apiUrl}RawMaterialExcelUpload/Kitchen`, { Rows: rows });
  }

  // ---------- Raw Material Excel Upload: bulk Raw Material / Item Recipe / Option Recipe ----------

  downloadRawMaterialBulkTemplate(): Observable<Blob> {
    return this.http.get(`${this.apiUrl}RawMaterialExcelUpload/RawMaterialTemplate`, { responseType: 'blob' });
  }

  readRawMaterialBulk(file: File): Observable<BackOfficeResult<ExcelRawMaterialReadResponse>> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.post<BackOfficeResult<ExcelRawMaterialReadResponse>>(`${this.apiUrl}RawMaterialExcelUpload/ReadRawMaterials`, body);
  }

  postRawMaterialBulk(rows: ExcelRawMaterialRowRequest[]): Observable<BackOfficeResult<ExcelBulkUploadResult>> {
    return this.http.post<BackOfficeResult<ExcelBulkUploadResult>>(`${this.apiUrl}RawMaterialExcelUpload/RawMaterials`, { Rows: rows });
  }

  downloadItemRecipeTemplate(): Observable<Blob> {
    return this.http.get(`${this.apiUrl}RawMaterialExcelUpload/ItemRecipeTemplate`, { responseType: 'blob' });
  }

  readItemRecipeBulk(file: File): Observable<BackOfficeResult<ExcelRecipeReadResponse>> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.post<BackOfficeResult<ExcelRecipeReadResponse>>(`${this.apiUrl}RawMaterialExcelUpload/ReadItemRecipes`, body);
  }

  postItemRecipeBulk(rows: ExcelRecipeRowRequest[]): Observable<BackOfficeResult<ExcelBulkUploadResult>> {
    return this.http.post<BackOfficeResult<ExcelBulkUploadResult>>(`${this.apiUrl}RawMaterialExcelUpload/ItemRecipes`, { Rows: rows });
  }

  downloadOptionRecipeTemplate(): Observable<Blob> {
    return this.http.get(`${this.apiUrl}RawMaterialExcelUpload/OptionRecipeTemplate`, { responseType: 'blob' });
  }

  readOptionRecipeBulk(file: File): Observable<BackOfficeResult<ExcelRecipeReadResponse>> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http.post<BackOfficeResult<ExcelRecipeReadResponse>>(`${this.apiUrl}RawMaterialExcelUpload/ReadOptionRecipes`, body);
  }

  postOptionRecipeBulk(rows: ExcelRecipeRowRequest[]): Observable<BackOfficeResult<ExcelBulkUploadResult>> {
    return this.http.post<BackOfficeResult<ExcelBulkUploadResult>>(`${this.apiUrl}RawMaterialExcelUpload/OptionRecipes`, { Rows: rows });
  }

  // ---------- Item ----------

  getItems(): Observable<ItemsResponse> {
    return this.http.get<ItemsResponse>(`${this.apiUrl}Item/Items`);
  }

  saveItem(request: SaveItemRequest): Observable<BackOfficeResult<Item>> {
    return this.http.post<BackOfficeResult<Item>>(`${this.apiUrl}Item/Save`, request);
  }

  deleteItem(id: number): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}Item/Delete`, { Id: id });
  }

  // ---------- Option and Addons ----------

  getOptionAddons(kind: OptionAddonKind): Observable<OptionAddonsResponse> {
    return this.http.get<OptionAddonsResponse>(`${this.apiUrl}${kind}/Rows`);
  }

  saveOptionAddon(kind: OptionAddonKind, request: SaveOptionAddonRequest): Observable<BackOfficeResult<OptionAddon>> {
    return this.http.post<BackOfficeResult<OptionAddon>>(`${this.apiUrl}${kind}/Save`, request);
  }

  deleteOptionAddon(kind: OptionAddonKind, id: string): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}${kind}/Delete`, { Id: id });
  }

  // ---------- Recipe Management (Item, Option, Addons) ----------

  getRecipeSetup(kind: RecipeKind): Observable<RecipeSetupResponse> {
    return this.http.get<RecipeSetupResponse>(`${this.apiUrl}${kind}/Setup`);
  }

  getRecipe(kind: RecipeKind, ownerId: string): Observable<BackOfficeResult<Recipe>> {
    return this.http.get<BackOfficeResult<Recipe>>(`${this.apiUrl}${kind}/Recipe`, { params: { ownerId } });
  }

  saveRecipe(kind: RecipeKind, request: SaveRecipeRequest): Observable<BackOfficeResult<Recipe>> {
    return this.http.post<BackOfficeResult<Recipe>>(`${this.apiUrl}${kind}/Save`, request);
  }

  // ---------- User Management ----------

  getUsers(): Observable<BackOfficeUser[]> {
    return this.http.get<BackOfficeUser[]>(`${this.apiUrl}UserManagement/Users`);
  }

  getUserMenus(userId: string): Observable<BackOfficeResult<UserMenusResponse>> {
    return this.http.get<BackOfficeResult<UserMenusResponse>>(`${this.apiUrl}UserManagement/UserMenus`, { params: { userId } });
  }

  saveUserMenus(request: SaveUserMenusRequest): Observable<BackOfficeResult> {
    return this.http.post<BackOfficeResult>(`${this.apiUrl}UserManagement/SaveUserMenus`, request);
  }
}
