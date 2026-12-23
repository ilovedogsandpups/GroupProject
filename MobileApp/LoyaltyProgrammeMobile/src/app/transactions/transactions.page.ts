import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RefresherCustomEvent } from '@ionic/angular/lazy';
import { Subscription } from 'rxjs';
import { LoyaltyService, PointTransactionItem } from '../services/loyalty.service';

@Component({
  selector: 'app-transactions',
  templateUrl: './transactions.page.html',
  styleUrls: ['./transactions.page.scss'],
  standalone: false,
})
export class TransactionsPage implements OnInit, OnDestroy {
  private readonly loyaltyService = inject(LoyaltyService);
  private readonly cdr = inject(ChangeDetectorRef);

  transactions: PointTransactionItem[] = [];
  filter: 'all' | 'earn' | 'redeem' = 'all';
  isLoading = true;
  private updatesSub?: Subscription;

  get filteredTransactions(): PointTransactionItem[] {
    if (this.filter === 'all') {
      return this.transactions;
    }
    return this.transactions.filter((t) => t.type === this.filter);
  }

  get totalEarned(): number {
    return this.transactions
      .filter((t) => t.points > 0)
      .reduce((sum, t) => sum + t.points, 0);
  }

  get totalRedeemed(): number {
    return this.transactions
      .filter((t) => t.points < 0)
      .reduce((sum, t) => sum + Math.abs(t.points), 0);
  }

  ngOnInit(): void {
    this.loadHistory();
    this.updatesSub = this.loyaltyService.updates$.subscribe(() => {
      this.loadHistory();
      this.cdr.detectChanges();
    });
  }

  ionViewWillEnter(): void {
    this.loadHistory();
  }

  ngOnDestroy(): void {
    this.updatesSub?.unsubscribe();
  }

  loadHistory(done?: () => void): void {
    const phone = this.loyaltyService.getMemberPhone();
    this.loyaltyService.getPointTransactions(phone).subscribe({
      next: (items) => {
        this.transactions = items;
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
    this.loadHistory(() => event.target.complete());
  }
}
