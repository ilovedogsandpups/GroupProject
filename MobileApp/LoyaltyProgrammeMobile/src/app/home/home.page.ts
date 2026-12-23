import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { RefresherCustomEvent } from '@ionic/angular/lazy';
import { Subscription, forkJoin } from 'rxjs';
import {
  LoyaltyService,
  MemberDetailsModel,
  PointTransactionItem,
  RewardItem,
  VoucherItem,
} from '../services/loyalty.service';
import { Unlock } from '../services/unlock';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  standalone: false,
})
export class HomePage implements OnInit, OnDestroy {
  private readonly loyaltyService = inject(LoyaltyService);
  private readonly unlock = inject(Unlock);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  member: MemberDetailsModel | null = null;
  vouchers: VoucherItem[] = [];
  rewards: RewardItem[] = [];
  recentTransactions: PointTransactionItem[] = [];
  isLoading = true;
  private updatesSub?: Subscription;

  get memberName(): string {
    return this.member?.Name?.trim() || 'Member';
  }

  get memberPoints(): number {
    return this.member?.Point ?? 0;
  }

  get memberTier(): string {
    const apiTier = this.member?.Tier?.trim();
    if (apiTier) {
      return apiTier;
    }
    const pts = this.memberPoints;
    if (pts >= 5000) return 'Platinum';
    if (pts >= 2000) return 'Gold';
    if (pts >= 1000) return 'Medium';
    return 'Beginner';
  }

  ngOnInit(): void {
    this.loadDashboard();
    this.updatesSub = this.loyaltyService.updates$.subscribe(() => {
      this.loadDashboard();
      this.cdr.detectChanges();
    });
  }

  ionViewWillEnter(): void {
    this.loadDashboard();
  }

  ngOnDestroy(): void {
    this.updatesSub?.unsubscribe();
  }

  loadDashboard(done?: () => void): void {
    const phone = this.loyaltyService.getMemberPhone();
    forkJoin({
      member: this.loyaltyService.getMemberDetails(phone),
      vouchers: this.loyaltyService.getAllVouchers(phone),
      rewards: this.loyaltyService.getAllRewards(),
      transactions: this.loyaltyService.getPointTransactions(phone),
    }).subscribe({
      next: ({ member, vouchers, rewards, transactions }) => {
        this.member = member;
        this.vouchers = vouchers.filter((v) => !v.isExpired);
        this.rewards = rewards.filter((r) => !r.isExpired);
        this.recentTransactions = transactions.slice(0, 4);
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
    this.loadDashboard(() => event.target.complete());
  }

  openVouchers(): void {
    this.router.navigate(['/tabs/vouchers'], { queryParams: { tab: 'vouchers' } });
  }

  openRewards(): void {
    this.router.navigate(['/tabs/vouchers'], { queryParams: { tab: 'rewards' } });
  }

  openHistory(): void {
    this.router.navigateByUrl('/tabs/transactions');
  }

  openQrPage(): void {
    this.unlock.requestOpenQrSheet();
  }

  getActivityIcon(item: PointTransactionItem): string {
    if (item.kind === 'voucher') return 'ticket-outline';
    if (item.kind === 'reward') return 'gift-outline';
    return 'restaurant-outline';
  }

  getActivityKindLabel(item: PointTransactionItem): string {
    if (item.kind === 'voucher') return 'Voucher';
    if (item.kind === 'reward') return 'Reward';
    return 'Points';
  }
}
