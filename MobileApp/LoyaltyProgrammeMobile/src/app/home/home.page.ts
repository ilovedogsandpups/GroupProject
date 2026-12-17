import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { RefresherCustomEvent } from '@ionic/angular/lazy';
import { forkJoin } from 'rxjs';
import {
  LoyaltyService,
  MemberDetailsModel,
  PointTransactionItem,
  VoucherItem,
} from '../services/loyalty.service';
import { Unlock } from '../services/unlock';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  standalone: false,
})
export class HomePage implements OnInit {
  private readonly loyaltyService = inject(LoyaltyService);
  private readonly unlock = inject(Unlock);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  member: MemberDetailsModel | null = null;
  vouchers: VoucherItem[] = [];
  recentTransactions: PointTransactionItem[] = [];
  isLoading = true;

  get memberName(): string {
    return this.member?.Name?.trim() || 'Pang Yi Xiang';
  }

  get memberPoints(): number {
    return this.member?.Point ?? 0;
  }

  get memberTier(): string {
    return this.member?.Tier?.trim() || 'Gold Member';
  }

  ngOnInit(): void {
    this.loadDashboard();
  }

  ionViewWillEnter(): void {
    this.loadDashboard();
  }

  loadDashboard(done?: () => void): void {
    const phone = this.loyaltyService.getMemberPhone();
    forkJoin({
      member: this.loyaltyService.getMemberDetails(phone),
      vouchers: this.loyaltyService.getAllVouchers(),
      transactions: this.loyaltyService.getPointTransactions(phone),
    }).subscribe({
      next: ({ member, vouchers, transactions }) => {
        this.member = member;
        this.vouchers = vouchers;
        this.recentTransactions = transactions.slice(0, 3);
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
    this.router.navigateByUrl('/tabs/vouchers');
  }

  openHistory(): void {
    this.router.navigateByUrl('/tabs/transactions');
  }

  async openQrPage(): Promise<void> {
    const verified = await this.unlock.verifyForQr();
    if (!verified) {
      return;
    }
    this.router.navigateByUrl('/tabs/qr-code', { state: { biometricVerified: true } });
  }
}
