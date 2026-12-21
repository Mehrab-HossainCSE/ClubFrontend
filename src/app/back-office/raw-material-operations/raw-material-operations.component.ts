import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { ChallanReturnData, RawMaterialRequisitionData, RequisitionApprovalData, ReceivingData, StockOperationData, UnreceivedPurchaseOrderLine } from '../shared/back-office.models';

type Operation = 'requisition' | 'approval' | 'receiving' | 'return' | 'damage' | 'challan-return';

@Component({
  selector: 'app-raw-material-operations',
  imports: [FormsModule, DecimalPipe, DatePipe],
  templateUrl: './raw-material-operations.component.html',
})
export class RawMaterialOperationsComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  readonly operation = inject(ActivatedRoute).snapshot.data['operation'] as Operation;
  readonly requisition = signal<RawMaterialRequisitionData | null>(null);
  readonly approvals = signal<RequisitionApprovalData | null>(null);
  readonly receiving = signal<ReceivingData | null>(null);
  readonly receiptLines = signal<(UnreceivedPurchaseOrderLine & { Qty: number; BonusQty: number; Cpu: number; ExpireDate: string })[]>([]);
  readonly stockData = signal<StockOperationData | null>(null);
  readonly challanData = signal<ChallanReturnData | null>(null);
  readonly stockLines = signal<{ RawMaterialId: number; RawMaterialName: string; UnitName: string; ExpireDate: string; Qty: number; BalanceQty: number }[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly supplierId = signal<number | null>(null);
  readonly groupId = signal<number | null>(null);
  readonly rawMaterialId = signal<number | null>(null);
  readonly appCost = signal('');
  readonly orderQty = signal('');
  readonly poDate = signal(new Date().toISOString().slice(0, 10));
  readonly deliveryDate = signal(new Date().toISOString().slice(0, 10));
  readonly remarks = signal('');
  readonly selectedPo = signal('');
  readonly challanNo = signal('');
  readonly selectedLot = signal('');
  readonly stockQty = signal('');
  readonly challanReference = signal('');
  readonly approvalLines = signal<RequisitionApprovalData['Details']>([]);
  readonly materials = computed(() => this.requisition()?.Materials.filter((m) => m.GroupId === this.groupId()) ?? []);
  readonly purchaseOrders = computed(() => this.receiving()?.PurchaseOrders.filter((p) => !this.supplierId() || p.SupplierId === this.supplierId()) ?? []);
  readonly totalQty = computed(() => this.requisition()?.Lines.reduce((n, l) => n + l.OrderQty, 0) ?? 0);
  readonly totalValue = computed(() => this.requisition()?.Lines.reduce((n, l) => n + l.AppCost * l.OrderQty, 0) ?? 0);

  ngOnInit(): void { this.load(); }
  load(): void {
    this.error.set('');
    if (this.operation === 'requisition') {
      this.api.getRawMaterialRequisition().subscribe({ next: (x) => { this.requisition.set(x); const id = x.Lines[0]?.SupplierId; this.supplierId.set(id ? Number(id) : this.supplierId()); }, error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load requisition data.")) });
    } else if (this.operation === 'approval') {
      this.api.getRequisitionApprovals().subscribe({ next: (x) => { this.approvals.set(x); if (!x.Requisitions.some((r) => r.PoNo === this.selectedPo())) { this.selectedPo.set(''); this.approvalLines.set([]); } }, error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load pending requisitions.")) });
    } else if (this.operation === 'receiving') {
      this.api.getRawMaterialReceiving().subscribe({ next: (x) => { this.receiving.set(x); }, error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load purchase orders.")) });
    } else if (this.operation === 'return' || this.operation === 'damage') {
      const request = this.operation === 'return' ? this.api.getRawMaterialReturnData() : this.api.getRawMaterialDamageData();
      request.subscribe({ next: (x) => this.stockData.set(x), error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load stock lots.")) });
    } else if (this.operation === 'challan-return') {
      this.api.getChallanReturns(this.supplierId() ?? undefined).subscribe({ next: (x) => this.challanData.set(x), error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load receiving challans.")) });
    }
  }
  selectMaterial(): void { const material = this.requisition()?.Materials.find((m) => m.Id === this.rawMaterialId()); this.appCost.set(material ? String(material.Cpu) : ''); }
  addLine(): void {
    const supplier = this.supplierId(), rawMaterial = this.rawMaterialId(), cost = Number(this.appCost()), qty = Number(this.orderQty());
    if (!supplier || !rawMaterial || cost <= 0 || qty <= 0) { this.error.set('Select a supplier and material, then enter a price and quantity above zero.'); return; }
    this.busy.set(true); this.error.set('');
    this.api.addRawMaterialRequisitionLine({ SupplierId: supplier, RawMaterialId: rawMaterial, AppCost: cost, OrderQty: qty }).subscribe({
      next: () => { this.busy.set(false); this.rawMaterialId.set(null); this.orderQty.set(''); this.appCost.set(''); this.load(); },
      error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't add the requisition line.")); },
    });
  }
  removeLine(id: number): void { this.busy.set(true); this.api.removeRawMaterialRequisitionLine(id).subscribe({ next: () => { this.busy.set(false); this.load(); }, error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't remove the requisition line.")); } }); }
  postRequisition(): void {
    const supplier = this.supplierId(); if (!supplier || !this.requisition()?.Lines.length) { this.error.set('Select a supplier and add at least one raw material.'); return; }
    if (this.deliveryDate() < this.poDate()) { this.error.set('Delivery date cannot be before the requisition date.'); return; }
    this.busy.set(true); this.api.postRawMaterialRequisition({ SupplierId: supplier, PoDate: this.poDate(), DeliveryDate: this.deliveryDate(), Remarks: this.remarks().trim() }).subscribe({
      next: (x) => { this.busy.set(false); this.message.set(`${x.Messages?.[0] ?? 'Requisition posted.'}${x.Data ? ` (${x.Data})` : ''}`); this.remarks.set(''); this.load(); },
      error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't post the requisition.")); },
    });
  }
  selectRequisition(poNo: string): void {
    this.selectedPo.set(poNo); this.approvalLines.set([]); this.error.set('');
    if (!poNo) return;
    this.api.getRequisitionApprovals(poNo).subscribe({ next: (x) => this.approvalLines.set(x.Details.map((d) => ({ ...d, OrderApprovedQty: d.OrderQty }))), error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load requisition details.")) });
  }
  updateApproval(index: number, field: 'AppCost' | 'OrderApprovedQty', value: string): void {
    const lines = [...this.approvalLines()]; lines[index] = { ...lines[index], [field]: Number(value) || 0 }; this.approvalLines.set(lines);
  }
  approve(): void {
    if (!this.selectedPo() || !this.approvalLines().length) { this.error.set('Select a pending requisition.'); return; }
    this.busy.set(true); this.api.approveRawMaterialRequisition({ PoNo: this.selectedPo(), Remarks: this.remarks().trim(), Lines: this.approvalLines().map((l) => ({ RawMaterialId: l.RawMaterialId, AppCost: l.AppCost, ApprovedQty: l.OrderApprovedQty })) }).subscribe({
      next: (x) => { this.busy.set(false); this.message.set(x.Messages?.[0] ?? 'Requisition approved.'); this.remarks.set(''); this.selectedPo.set(''); this.approvalLines.set([]); this.load(); },
      error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't approve the requisition.")); },
    });
  }

  loadPurchaseOrder(poNo: string): void {
    this.selectedPo.set(poNo); this.receiptLines.set([]); this.error.set('');
    if (!poNo) return;
    this.api.getUnreceivedPurchaseOrderLines(poNo).subscribe({ next: (rows) => this.receiptLines.set(rows.map((x) => ({ ...x, Qty: 0, BonusQty: 0, Cpu: x.AppCost, ExpireDate: '' }))), error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load purchase order lines.")) });
  }
  updateReceiptLine(index: number, field: 'Qty' | 'BonusQty' | 'Cpu' | 'ExpireDate', value: string): void {
    const lines = [...this.receiptLines()]; lines[index] = { ...lines[index], [field]: field === 'ExpireDate' ? value : Number(value) || 0 }; this.receiptLines.set(lines);
  }
  postReceiving(): void {
    const lines = this.receiptLines().filter((l) => l.Qty > 0);
    if (!this.selectedPo() || !lines.length) { this.error.set('Select a purchase order and enter received quantities.'); return; }
    if (this.receiving()?.TracksExpiry && lines.some((l) => !l.ExpireDate)) { this.error.set('Enter an expiry date for each received material.'); return; }
    this.busy.set(true); this.api.postRawMaterialReceiving({ PoNo: this.selectedPo(), ChallanReference: this.challanReference().trim(), Remarks: this.remarks().trim(), Lines: lines.map((l) => ({ RawMaterialId: l.RawMaterialId, Qty: l.Qty, BonusQty: l.BonusQty, Cpu: l.Cpu, ExpireDate: l.ExpireDate })) }).subscribe({
      next: (x) => { this.busy.set(false); this.message.set(`${x.Messages?.[0] ?? 'Receiving posted.'}${x.Data ? ` (${x.Data})` : ''}`); this.selectedPo.set(''); this.receiptLines.set([]); this.remarks.set(''); this.challanReference.set(''); this.load(); },
      error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't post receiving.")); },
    });
  }
  addStockLine(): void {
    const [idText, date] = this.selectedLot().split('|'); const lot = this.stockData()?.Lots.find((l) => l.RawMaterialId === Number(idText) && l.ExpireDate.slice(0, 10) === date); const qty = Number(this.stockQty());
    if (!lot || qty <= 0) { this.error.set('Select a stock lot and enter a quantity above zero.'); return; }
    const existing = this.stockLines().find((l) => l.RawMaterialId === lot.RawMaterialId && l.ExpireDate.slice(0, 10) === date);
    const lines = existing ? this.stockLines().map((l) => l === existing ? { ...l, Qty: l.Qty + qty } : l) : [...this.stockLines(), { RawMaterialId: lot.RawMaterialId, RawMaterialName: lot.RawMaterialName, UnitName: lot.UnitName, ExpireDate: date, Qty: qty, BalanceQty: lot.BalanceQty }];
    if (lines.some((l) => l.Qty > l.BalanceQty)) { this.error.set('Quantity cannot exceed the available lot balance.'); return; }
    this.stockLines.set(lines); this.stockQty.set(''); this.selectedLot.set(''); this.error.set('');
  }
  removeStockLine(index: number): void { this.stockLines.set(this.stockLines().filter((_, i) => i !== index)); }
  postStockOperation(): void {
    const supplierId = this.supplierId();
    if (!supplierId || !this.stockLines().length) { this.error.set('Select supplier and at least one stock lot.'); return; }
    const request = { SupplierId: supplierId, OperationDate: this.poDate(), Remarks: this.remarks().trim(), Lines: this.stockLines().map((l) => ({ RawMaterialId: l.RawMaterialId, ExpireDate: l.ExpireDate, Qty: l.Qty })) };
    const call = this.operation === 'return' ? this.api.postRawMaterialReturn(request) : this.api.postRawMaterialDamage(request);
    this.busy.set(true); call.subscribe({ next: (x) => { this.busy.set(false); this.message.set(`${x.Messages?.[0] ?? 'Challan posted.'}${x.Data ? ` (${x.Data})` : ''}`); this.stockLines.set([]); this.remarks.set(''); this.load(); }, error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't post stock operation.")); } });
  }
  postChallanReturn(): void {
    if (!this.challanNo()) { this.error.set('Select a receiving challan.'); return; }
    this.busy.set(true); this.api.postChallanReturn({ ChallanNo: this.challanNo(), Remarks: this.remarks().trim() }).subscribe({ next: (x) => { this.busy.set(false); this.message.set(`${x.Messages?.[0] ?? 'Return challan posted.'}${x.Data ? ` (${x.Data})` : ''}`); this.challanNo.set(''); this.remarks.set(''); this.load(); }, error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't post challan return.")); } });
  }
}
