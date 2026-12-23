import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import {
  MemberDetails,
  PointRecord,
  PosTransactionItem,
  SpendRecord,
} from '../../core/models/pos.models';
import { PosApiService } from '../../core/services/pos-api.service';
import { PosSessionService } from '../../core/services/pos-session.service';

@Component({
  selector: 'app-transactions',
  templateUrl: './transactions.page.html',
  styleUrls: ['./transactions.page.scss'],
  standalone: false,
})
export class TransactionsPage implements OnInit {
  customer: MemberDetails | null = null;
  allTransactions: PosTransactionItem[] = [];
  filter: 'all' | 'sale' | 'point' = 'all';
  isLoading = false;
  errorMessage = '';

  constructor(
    private readonly posApi: PosApiService,
    private readonly posSession: PosSessionService,
    private readonly router: Router,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.customer = this.posSession.customer;
    if (!this.customer?.PhoneNumber) {
      this.router.navigate(['/find-customer'], { replaceUrl: true });
      return;
    }
    this.loadTransactions();
  }

  get customerInitial(): string {
    return (this.customer?.Name || '?').trim().charAt(0).toUpperCase();
  }

  get filteredTransactions(): PosTransactionItem[] {
    if (this.filter === 'all') {
      return this.allTransactions;
    }
    return this.allTransactions.filter((t) => t.type === this.filter);
  }

  loadTransactions(): void {
    const phone = this.customer?.PhoneNumber;
    if (!phone) return;

    this.isLoading = true;
    this.errorMessage = '';

    forkJoin({
      sales: this.posApi.getMemberSpendRecords(phone).pipe(catchError(() => of([]))),
      points: this.posApi.getAssignPointRecords(phone).pipe(catchError(() => of([]))),
      wallet: this.posApi.getWalletDetails(phone).pipe(catchError(() => of(null))),
    })
      .pipe(
        finalize(() => {
          this.isLoading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: ({ sales, points, wallet }) => {
          const walletObj = Array.isArray(wallet) ? wallet[0] : wallet;
          const bonus = Number(
            walletObj?.PointBonus ??
              (walletObj as Record<string, unknown> | null)?.['pointBonus']
          );
          const multiplier = Number.isFinite(bonus) && bonus > 0 ? bonus : 1;

          const saleItems = (Array.isArray(sales) ? sales : []).map((s, idx) =>
            this.mapSale(s, idx, multiplier)
          );
          const pointItems = (Array.isArray(points) ? points : []).map((p, idx) =>
            this.mapPoint(p, idx)
          );

          this.allTransactions = [...saleItems, ...pointItems].sort(
            (a, b) => b.date.getTime() - a.date.getTime()
          );
          this.cdr.detectChanges();
        },
        error: () => {
          this.errorMessage = 'Could not load transactions.';
          this.cdr.detectChanges();
        },
      });
  }

  onNextCustomer(): void {
    this.posSession.clearCustomer();
    this.router.navigate(['/find-customer'], { replaceUrl: true });
  }

  private mapSale(
    s: SpendRecord,
    idx: number,
    multiplier: number
  ): PosTransactionItem {
    const amount = Number(s.GrandAmount ?? s.Amount ?? 0);
    const pts = Number(s.RewardPoint ?? Math.floor(amount * multiplier));
    return {
      id: `sale-${s.SpendId ?? s.Id ?? idx}`,
      type: 'sale',
      title: `Sale RM${amount.toFixed(2)}`,
      subtitle: s.StaffName ? `By ${s.StaffName}` : 'Cash sale',
      date: s.SpendTime ? new Date(s.SpendTime) : new Date(0),
      points: pts,
      amount,
    };
  }

  private mapPoint(p: PointRecord, idx: number): PosTransactionItem {
    const pts = Number(p.Point ?? 0);
    return {
      id: `point-${p.PointRecordId ?? p.Id ?? idx}`,
      type: 'point',
      title: p.Description || 'Points assigned',
      subtitle: p.StaffName ? `By ${p.StaffName}` : 'Points record',
      date: p.DateAssign ? new Date(p.DateAssign) : new Date(0),
      points: pts,
    };
  }
}
