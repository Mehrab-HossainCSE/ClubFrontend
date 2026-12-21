import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { apiErrorMessage } from '../../core/services/api-error';
import { BackOfficeApiService } from '../shared/back-office-api.service';
import { RawMaterialPurchaseOrderData } from '../shared/back-office.models';

@Component({
  selector: 'app-raw-material-purchase-order',
  imports: [FormsModule, DecimalPipe],
  templateUrl: './raw-material-purchase-order.component.html',
})
export class RawMaterialPurchaseOrderComponent implements OnInit {
  private readonly api = inject(BackOfficeApiService);
  readonly data = signal<RawMaterialPurchaseOrderData | null>(null);
  readonly error = signal('');
  readonly message = signal('');
  readonly busy = signal(false);
  readonly supplierId = signal<number | null>(null);
  readonly groupId = signal<number | null>(null);
  readonly rawMaterialId = signal<number | null>(null);
  readonly appCost = signal('');
  readonly orderQty = signal('');
  readonly requisitionNo = signal('');
  readonly poDate = signal(new Date().toISOString().slice(0, 10));
  readonly deliveryDate = signal(new Date().toISOString().slice(0, 10));
  readonly remarks = signal('');
  readonly materials = computed(() => this.data()?.Materials.filter((m) => m.GroupId === this.groupId()) ?? []);
  readonly requisitions = computed(() => this.data()?.Requisitions.filter((r) => r.SupplierId === this.supplierId()) ?? []);
  readonly totalQty = computed(() => this.data()?.Lines.reduce((n, l) => n + l.OrderQty, 0) ?? 0);
  readonly totalValue = computed(() => this.data()?.Lines.reduce((n, l) => n + l.AppCost * l.OrderQty, 0) ?? 0);

  ngOnInit(): void { this.load(); }
  load(): void {
    this.api.getRawMaterialPurchaseOrder().subscribe({
      next: (data) => {
        this.data.set(data);
        const supplier = data.Lines[0]?.SupplierId;
        this.supplierId.set(supplier ? Number(supplier) : this.supplierId());
        this.requisitionNo.set(data.LoadedRequisitionNo ?? this.requisitionNo());
        this.error.set('');
      },
      error: (e) => this.error.set(apiErrorMessage(e, "Couldn't load purchase order data.")),
    });
  }
  selectMaterial(): void {
    const material = this.data()?.Materials.find((m) => m.Id === this.rawMaterialId());
    this.appCost.set(material ? String(material.Cpu) : '');
  }
  addLine(): void {
    if (this.requisitionNo()) { this.error.set('Clear the approved requisition draft before adding manual order lines.'); return; }
    const supplierId = this.supplierId();
    const rawMaterialId = this.rawMaterialId();
    const appCost = Number(this.appCost());
    const orderQty = Number(this.orderQty());
    if (!supplierId || !rawMaterialId || appCost <= 0 || orderQty <= 0) { this.error.set('Select supplier and raw material, then enter a price and quantity above zero.'); return; }
    this.busy.set(true); this.error.set(''); this.message.set('');
    this.api.addRawMaterialPurchaseOrderLine({ SupplierId: supplierId, RawMaterialId: rawMaterialId, AppCost: appCost, OrderQty: orderQty }).subscribe({
      next: () => { this.busy.set(false); this.rawMaterialId.set(null); this.orderQty.set(''); this.appCost.set(''); this.load(); },
      error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't add the purchase order line.")); },
    });
  }
  removeLine(id: number): void {
    if (this.requisitionNo()) { this.error.set('Clear the approved requisition draft before editing its lines.'); return; }
    this.busy.set(true); this.error.set('');
    this.api.removeRawMaterialPurchaseOrderLine(id).subscribe({ next: () => { this.busy.set(false); this.load(); }, error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't remove the line.")); } });
  }
  loadRequisition(): void {
    const supplierId = this.supplierId(); const requisitionNo = this.requisitionNo();
    if (!supplierId || !requisitionNo) { this.error.set('Select supplier and approved requisition.'); return; }
    this.busy.set(true); this.error.set(''); this.message.set('');
    this.api.loadApprovedPurchaseRequisition({ SupplierId: supplierId, RequisitionNo: requisitionNo }).subscribe({
      next: (result) => { this.busy.set(false); this.message.set(result.Messages?.[0] ?? 'Approved requisition loaded.'); this.load(); },
      error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't load the approved requisition.")); },
    });
  }
  post(): void {
    const supplierId = this.supplierId();
    if (!supplierId || !this.data()?.Lines.length) { this.error.set('Select a supplier and add at least one raw material.'); return; }
    if (this.deliveryDate() < this.poDate()) { this.error.set('Delivery date cannot be before the purchase order date.'); return; }
    this.busy.set(true); this.error.set(''); this.message.set('');
    this.api.postRawMaterialPurchaseOrder({ SupplierId: supplierId, PoDate: this.poDate(), DeliveryDate: this.deliveryDate(), Remarks: this.remarks().trim(), RequisitionNo: this.requisitionNo() }).subscribe({
      next: (result) => { this.busy.set(false); this.message.set(`${result.Messages?.[0] ?? 'Purchase order posted.'}${result.Data ? ` (${result.Data})` : ''}`); this.requisitionNo.set(''); this.remarks.set(''); this.load(); },
      error: (e) => { this.busy.set(false); this.error.set(apiErrorMessage(e, "Couldn't post the purchase order.")); },
    });
  }
}
