import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { RefresherCustomEvent } from '@ionic/angular/lazy';
import { forkJoin } from 'rxjs';
import { LoyaltyService, VoucherItem } from '../services/loyalty.service';

export type VoucherStatusFilter = 'active' | 'expired';

@Component({
  selector: 'app-vouchers',
  templateUrl: './vouchers.page.html',
  styleUrls: ['./vouchers.page.scss'],
  standalone: false,
})
export class VouchersPage implements OnInit {
  private readonly loyaltyService = inject(LoyaltyService);
  private readonly cdr = inject(ChangeDetectorRef);

  allVouchers: VoucherItem[] = [];
  myVouchers: VoucherItem[] = [];
  activeTab: 'all' | 'mine' = 'all';
  statusFilter: VoucherStatusFilter = 'active';
  selectedVoucher: VoucherItem | null = null;
  isLoading = true;

  get baseVouchers(): VoucherItem[] {
    return this.activeTab === 'mine' ? this.myVouchers : this.allVouchers;
  }

  get activeCount(): number {
    return this.baseVouchers.filter((v) => !v.isExpired).length;
  }

  get expiredCount(): number {
    return this.baseVouchers.filter((v) => v.isExpired).length;
  }

  get displayedVouchers(): VoucherItem[] {
    return this.statusFilter === 'expired'
      ? this.baseVouchers.filter((v) => v.isExpired)
      : this.baseVouchers.filter((v) => !v.isExpired);
  }

  ngOnInit(): void {
    this.loadVouchers();
  }

  ionViewWillEnter(): void {
    this.loadVouchers();
  }

  onTabChange(tab: 'all' | 'mine'): void {
    this.activeTab = tab;
    this.statusFilter = 'active';
    this.cdr.detectChanges();
  }

  setStatusFilter(filter: VoucherStatusFilter): void {
    this.statusFilter = filter;
    this.cdr.detectChanges();
  }

  loadVouchers(done?: () => void): void {
    const phone = this.loyaltyService.getMemberPhone();
    forkJoin({
      all: this.loyaltyService.getAllVouchers(),
      mine: this.loyaltyService.getMemberVouchers(phone),
    }).subscribe({
      next: ({ all, mine }) => {
        this.allVouchers = all;
        this.myVouchers = mine;
        this.isLoading = false;
        this.cdr.detectChanges();
        done?.();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
        done?.();
      },
    });
  }

  handleRefresh(event: RefresherCustomEvent): void {
    this.loadVouchers(() => event.target.complete());
  }

  openDetail(voucher: VoucherItem): void {
    this.selectedVoucher = voucher;
    this.cdr.detectChanges();
  }

  closeDetail(): void {
    this.selectedVoucher = null;
    this.cdr.detectChanges();
  }
}
