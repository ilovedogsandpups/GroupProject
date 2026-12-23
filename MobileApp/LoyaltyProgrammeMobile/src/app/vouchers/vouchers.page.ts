import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RefresherCustomEvent, ToastController } from '@ionic/angular/lazy';
import { forkJoin } from 'rxjs';
import { LoyaltyService, VoucherItem } from '../services/loyalty.service';
import { Unlock } from '../services/unlock';

export type VoucherStatusFilter = 'active' | 'used' | 'expired';

const VOUCHER_QR_SECONDS = 300; // 5 minutes

@Component({
  selector: 'app-vouchers',
  templateUrl: './vouchers.page.html',
  styleUrls: ['./vouchers.page.scss'],
  standalone: false,
})
export class VouchersPage implements OnInit, OnDestroy {
  private readonly loyaltyService = inject(LoyaltyService);
  private readonly unlock = inject(Unlock);
  private readonly toastCtrl = inject(ToastController);
  private readonly cdr = inject(ChangeDetectorRef);

  allVouchers: VoucherItem[] = [];
  myVouchers: VoucherItem[] = [];
  memberPoints = 0;
  activeTab: 'all' | 'mine' = 'all';
  statusFilter: VoucherStatusFilter = 'active';
  selectedVoucher: VoucherItem | null = null;
  isLoading = true;

  // 5-minute single-use Voucher QR state
  isVoucherQrOpen = false;
  activeQrVoucher: VoucherItem | null = null;
  voucherQrDataUrl = '';
  qrCountdown = VOUCHER_QR_SECONDS;
  isQrExpired = false;
  private qrTimerId: ReturnType<typeof setInterval> | null = null;
  private pollTimerId: ReturnType<typeof setInterval> | null = null;

  get baseVouchers(): VoucherItem[] {
    return this.activeTab === 'mine' ? this.myVouchers : this.allVouchers;
  }

  get activeCount(): number {
    return this.baseVouchers.filter((v) => !v.isExpired && !v.isUsed).length;
  }

  get usedCount(): number {
    return this.myVouchers.filter((v) => !!v.isUsed).length;
  }

  get expiredCount(): number {
    return this.baseVouchers.filter((v) => v.isExpired && !v.isUsed).length;
  }

  get displayedVouchers(): VoucherItem[] {
    if (this.statusFilter === 'used') {
      return this.baseVouchers.filter((v) => !!v.isUsed);
    }
    if (this.statusFilter === 'expired') {
      return this.baseVouchers.filter((v) => v.isExpired && !v.isUsed);
    }
    return this.baseVouchers.filter((v) => !v.isExpired && !v.isUsed);
  }

  get formattedQrCountdown(): string {
    const mins = Math.floor(this.qrCountdown / 60);
    const secs = this.qrCountdown % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  get qrProgressPercent(): number {
    return (this.qrCountdown / VOUCHER_QR_SECONDS) * 100;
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
      member: this.loyaltyService.getMemberDetails(phone),
    }).subscribe({
      next: ({ all, mine, member }) => {
        this.allVouchers = all;
        this.myVouchers = mine;
        this.memberPoints = member?.Point ?? 0;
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

  isAlreadyClaimed(voucher: VoucherItem): boolean {
    return this.myVouchers.some(
      (v) =>
        v.id === voucher.id ||
        (!!v.rewardId && v.rewardId === voucher.rewardId) ||
        v.name.toLowerCase() === voucher.name.toLowerCase()
    );
  }

  isAlreadyUsed(voucher: VoucherItem): boolean {
    return this.myVouchers.some(
      (v) =>
        !!v.isUsed &&
        (v.id === voucher.id ||
          (!!v.rewardId && v.rewardId === voucher.rewardId) ||
          v.name.toLowerCase() === voucher.name.toLowerCase())
    );
  }

  async claimVoucher(voucher: VoucherItem): Promise<void> {
    const required = voucher.pointsRequired ?? 0;
    if (this.memberPoints < required) {
      await this.showToast(
        `You need ${required} pts to claim this voucher (current: ${this.memberPoints} pts).`
      );
      return;
    }

    const phone = this.loyaltyService.getMemberPhone();
    this.loyaltyService.claimVoucherLocally(voucher, phone);
    this.loadVouchers();
    this.closeDetail();
    await this.showToast('Voucher has been added to My Vouchers list!');
  }

  async useVoucherNow(voucher: VoucherItem): Promise<void> {
    const verified = await this.unlock.verifyForQr();
    if (!verified) {
      return;
    }

    const phone = this.loyaltyService.getMemberPhone();
    const expiresAt = Date.now() + VOUCHER_QR_SECONDS * 1000;
    const pendingVoucher =
      this.loyaltyService.markVoucherPending(voucher.id, expiresAt, phone) || voucher;

    this.closeDetail();
    this.activeQrVoucher = pendingVoucher;
    this.isQrExpired = false;
    this.qrCountdown = VOUCHER_QR_SECONDS;
    const payload = this.loyaltyService.createVoucherQrPayload(pendingVoucher, phone);
    this.voucherQrDataUrl = await this.loyaltyService.generateQrDataUrl(payload);
    this.isVoucherQrOpen = true;
    this.startQrTimers();
    this.loadVouchers();
    this.cdr.detectChanges();
  }

  closeVoucherQr(): void {
    this.isVoucherQrOpen = false;
    this.stopQrTimers();
    this.loadVouchers();
    this.cdr.detectChanges();
  }

  private startQrTimers(): void {
    this.stopQrTimers();
    this.qrTimerId = setInterval(() => {
      if (this.qrCountdown > 1) {
        this.qrCountdown -= 1;
      } else {
        this.qrCountdown = 0;
        this.isQrExpired = true;
        this.stopQrTimers();
      }
      this.cdr.detectChanges();
    }, 1000);

    // Poll API every 5 seconds to detect if POS has scanned and redeemed this voucher
    this.pollTimerId = setInterval(() => {
      const targetId = this.activeQrVoucher?.id;
      if (!targetId) {
        return;
      }
      const phone = this.loyaltyService.getMemberPhone();
      this.loyaltyService.getMemberVouchers(phone).subscribe((mine) => {
        this.myVouchers = mine;
        const updated = mine.find((v) => v.id === targetId);
        if (updated?.isUsed) {
          this.closeVoucherQr();
          this.showToast('Voucher scanned by POS and marked as Used!');
        }
      });
    }, 5000);
  }

  private stopQrTimers(): void {
    if (this.qrTimerId) {
      clearInterval(this.qrTimerId);
      this.qrTimerId = null;
    }
    if (this.pollTimerId) {
      clearInterval(this.pollTimerId);
      this.pollTimerId = null;
    }
  }

  private async showToast(message: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2400,
      position: 'bottom',
      color: 'dark',
    });
    await toast.present();
  }

  ngOnDestroy(): void {
    this.stopQrTimers();
  }
}
