import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { RefresherCustomEvent, ToastController } from '@ionic/angular/lazy';
import { Subscription, Observable, forkJoin } from 'rxjs';
import {
  CatalogItem,
  CatalogItemKind,
  LoyaltyService,
  RewardItem,
  VoucherItem,
} from '../services/loyalty.service';
import { Unlock } from '../services/unlock';

export type ItemStatusFilter = 'available' | 'redeemed' | 'expired';

const REDEMPTION_QR_SECONDS = 300; // 5 minutes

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
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);

  // Vouchers (from MemberVoucher + MemberAccount voucher endpoints)
  allVouchers: VoucherItem[] = [];
  myVouchers: VoucherItem[] = [];

  // Rewards (from MemberReward + MemberAccount reward endpoints)
  allRewards: RewardItem[] = [];
  myRewards: RewardItem[] = [];

  memberPoints = 0;
  activeSection: CatalogItemKind = 'voucher';
  statusFilter: ItemStatusFilter = 'available';
  selectedItem: CatalogItem | null = null;
  isDetailLoading = false;
  isLoading = true;

  // 5-minute single-use redemption QR state
  isRedeemQrOpen = false;
  activeQrItem: CatalogItem | null = null;
  activeQrRef = '';
  redeemQrDataUrl = '';
  qrCountdown = REDEMPTION_QR_SECONDS;
  isQrExpired = false;
  private qrTimerId: ReturnType<typeof setInterval> | null = null;
  private pollTimerId: ReturnType<typeof setInterval> | null = null;
  private querySub?: Subscription;
  private updatesSub?: Subscription;

  get isVoucherSection(): boolean {
    return this.activeSection === 'voucher';
  }

  get currentCatalog(): CatalogItem[] {
    return this.isVoucherSection ? this.allVouchers : this.allRewards;
  }

  get currentHistory(): CatalogItem[] {
    return this.isVoucherSection ? this.myVouchers : this.myRewards;
  }

  get availableItems(): CatalogItem[] {
    return this.currentCatalog.filter((item) => !item.isExpired && !item.isUsed);
  }

  get redeemedItems(): CatalogItem[] {
    return this.currentHistory.filter((item) => item.isUsed);
  }

  get expiredItems(): CatalogItem[] {
    return this.currentCatalog.filter((item) => item.isExpired && !item.isUsed);
  }

  get availableCount(): number {
    return this.availableItems.length;
  }

  get redeemedCount(): number {
    return this.redeemedItems.length;
  }

  get expiredCount(): number {
    return this.expiredItems.length;
  }

  get displayedItems(): CatalogItem[] {
    if (this.statusFilter === 'redeemed') {
      return this.redeemedItems;
    }
    if (this.statusFilter === 'expired') {
      return this.expiredItems;
    }
    return this.availableItems;
  }

  get formattedQrCountdown(): string {
    const mins = Math.floor(this.qrCountdown / 60);
    const secs = this.qrCountdown % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  get qrProgressPercent(): number {
    return (this.qrCountdown / REDEMPTION_QR_SECONDS) * 100;
  }

  ngOnInit(): void {
    this.querySub = this.route.queryParams.subscribe((params) => {
      const tab = String(params['tab'] || '').toLowerCase();
      if (tab === 'rewards' || tab === 'reward') {
        this.activeSection = 'reward';
        this.statusFilter = 'available';
      } else if (tab === 'vouchers' || tab === 'voucher') {
        this.activeSection = 'voucher';
        this.statusFilter = 'available';
      }
      this.cdr.detectChanges();
    });

    this.updatesSub = this.loyaltyService.updates$.subscribe(() => {
      this.loadAllData();
    });

    this.loadAllData();
  }

  ionViewWillEnter(): void {
    this.loadAllData();
  }

  onSectionChange(section: CatalogItemKind): void {
    this.activeSection = section;
    this.statusFilter = 'available';
    this.cdr.detectChanges();
  }

  setStatusFilter(filter: ItemStatusFilter): void {
    this.statusFilter = filter;
    this.cdr.detectChanges();
  }

  loadAllData(done?: () => void): void {
    const phone = this.loyaltyService.getMemberPhone();
    forkJoin({
      allVouchers: this.loyaltyService.getAllVouchers(phone),
      myVouchers: this.loyaltyService.getMemberVouchers(phone),
      allRewards: this.loyaltyService.getAllRewards(),
      myRewards: this.loyaltyService.getMemberRewards(phone),
      member: this.loyaltyService.getMemberDetails(phone),
    }).subscribe({
      next: ({ allVouchers, myVouchers, allRewards, myRewards, member }) => {
        this.allVouchers = allVouchers;
        this.myVouchers = myVouchers;
        this.allRewards = allRewards;
        this.myRewards = myRewards;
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
    this.loadAllData(() => event.target.complete());
  }

  openDetail(item: CatalogItem): void {
    this.selectedItem = item;
    this.isDetailLoading = false;
    this.cdr.detectChanges();

    // Sync latest item details from the dedicated API endpoint if RewardId is available
    const lookupId = item.rewardId;
    if (!lookupId || item.isUsed) {
      return;
    }

    this.isDetailLoading = true;
    const phone = this.loyaltyService.getMemberPhone();
    const detail$: Observable<CatalogItem | null> =
      item.kind === 'voucher'
        ? this.loyaltyService.getVoucherById(lookupId, phone)
        : this.loyaltyService.getRewardById(lookupId);

    detail$.subscribe({
      next: (fresh) => {
        this.isDetailLoading = false;
        if (fresh && this.selectedItem?.id === item.id) {
          this.selectedItem = {
            ...item,
            ...fresh,
            kind: item.kind,
            isUsed: item.isUsed,
          };
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isDetailLoading = false;
        this.cdr.detectChanges();
      },
    });
  }

  closeDetail(): void {
    this.selectedItem = null;
    this.isDetailLoading = false;
    this.cdr.detectChanges();
  }

  isAlreadyRedeemedInApi(item: CatalogItem): boolean {
    const list = item.kind === 'voucher' ? this.myVouchers : this.myRewards;
    return list.some(
      (existing) =>
        existing.isUsed &&
        ((!!item.rewardId && existing.rewardId === item.rewardId) ||
          existing.id === item.id ||
          (!!item.referenceNumber && existing.referenceNumber === item.referenceNumber))
    );
  }

  async redeemNow(item: CatalogItem): Promise<void> {
    const required = item.pointsRequired ?? 0;
    if (required > 0 && this.memberPoints < required) {
      await this.showToast(
        `You need ${required} pts to redeem this ${item.kind} (current: ${this.memberPoints} pts).`
      );
      return;
    }

    const verified = await this.unlock.verifyForQr();
    if (!verified) {
      return;
    }

    const phone = this.loyaltyService.getMemberPhone();
    const { payload, referenceNumber } = this.loyaltyService.createRedemptionQrPayload(
      item,
      phone
    );

    this.closeDetail();
    this.activeQrItem = item;
    this.activeQrRef = referenceNumber;
    this.isQrExpired = false;
    this.qrCountdown = REDEMPTION_QR_SECONDS;
    this.redeemQrDataUrl = await this.loyaltyService.generateQrDataUrl(payload);
    this.isRedeemQrOpen = true;
    this.startQrTimers(item);
    this.cdr.detectChanges();
  }

  closeRedeemQr(): void {
    this.isRedeemQrOpen = false;
    this.stopQrTimers();
    this.loadAllData();
    this.cdr.detectChanges();
  }

  private startQrTimers(item: CatalogItem): void {
    this.stopQrTimers();

    const baselineCount =
      item.kind === 'voucher'
        ? this.myVouchers.filter((v) => v.isUsed).length
        : this.myRewards.filter((r) => r.isUsed).length;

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

    // Poll the matching API endpoint every 5 seconds to detect POS redemption
    this.pollTimerId = setInterval(() => {
      const phone = this.loyaltyService.getMemberPhone();
      const history$ =
        item.kind === 'voucher'
          ? this.loyaltyService.getMemberVouchers(phone)
          : this.loyaltyService.getMemberRewards(phone);

      forkJoin({
        history: history$,
        member: this.loyaltyService.getMemberDetails(phone),
      }).subscribe(({ history, member }) => {
        if (item.kind === 'voucher') {
          this.myVouchers = history as VoucherItem[];
        } else {
          this.myRewards = history as RewardItem[];
        }
        this.memberPoints = member?.Point ?? this.memberPoints;

        const usedCount = history.filter((h) => h.isUsed).length;
        const matchedRef = history.some(
          (h) =>
            h.isUsed &&
            ((!!this.activeQrRef && h.referenceNumber === this.activeQrRef) ||
              (!!item.rewardId && h.rewardId === item.rewardId))
        );

        if (usedCount > baselineCount || matchedRef) {
          const label = item.kind === 'voucher' ? 'Voucher' : 'Reward';
          this.loyaltyService.notifyStateChanged();
          this.closeRedeemQr();
          this.showToast(`${label} redeemed and synced with the server!`);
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
    this.querySub?.unsubscribe();
    this.updatesSub?.unsubscribe();
    this.stopQrTimers();
  }
}
