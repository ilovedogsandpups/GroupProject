import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ToastController } from '@ionic/angular';
import { of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { MemberDetails } from '../../core/models/pos.models';
import { PosApiService } from '../../core/services/pos-api.service';
import { PosSessionService } from '../../core/services/pos-session.service';

@Component({
  selector: 'app-sale-points',
  templateUrl: './sale-points.page.html',
  styleUrls: ['./sale-points.page.scss'],
  standalone: false,
})
export class SalePointsPage implements OnInit {
  customer: MemberDetails | null = null;
  amount: number | null = null;
  staffPassword = '';
  isLoading = false;
  errorMessage = '';

  constructor(
    private readonly posApi: PosApiService,
    private readonly posSession: PosSessionService,
    private readonly toastCtrl: ToastController,
    private readonly router: Router,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.customer = this.posSession.customer;
    if (!this.customer?.PhoneNumber) {
      this.router.navigate(['/find-customer'], { replaceUrl: true });
    }
  }

  get customerInitial(): string {
    return (this.customer?.Name || '?').trim().charAt(0).toUpperCase();
  }

  get calculatedPoints(): number {
    const val = Number(this.amount);
    if (!Number.isFinite(val) || val <= 0) {
      return 0;
    }
    return Math.floor(val);
  }

  onConfirm(): void {
    this.errorMessage = '';

    const billAmount = Number(this.amount);
    if (!Number.isFinite(billAmount) || billAmount <= 0) {
      this.errorMessage = 'Please enter a bill amount greater than 0.';
      return;
    }

    if (!this.staffPassword.trim()) {
      this.errorMessage = 'Please enter the staff password.';
      return;
    }

    const phone = this.customer?.PhoneNumber;
    const merchant = this.posSession.merchant;
    if (!phone || !merchant) {
      this.router.navigate(['/find-customer'], { replaceUrl: true });
      return;
    }

    const expectedPoints = Math.floor(billAmount);
    const refNumber = `POS-${Date.now()}`;
    const staffName = merchant.StaffName || 'Cashier';
    let pointsBefore = this.customer?.Point ?? 0;

    this.isLoading = true;

    // 1. Check current points balance before CashSpend to avoid adding points twice.
    this.posApi
      .getMemberDetails(phone)
      .pipe(
        catchError(() => of(this.customer)),
        switchMap((beforeDetails) => {
          pointsBefore = Number(beforeDetails?.Point ?? pointsBefore);
          return this.posApi.cashSpend({
            ReferenceNumber: refNumber,
            Amount: billAmount,
            PhoneNumber: phone,
            PaymentMethod: 'Cash',
            ReceiptXaml: '',
            UseStampDiscount: false,
            DiscountAmount: 0,
            GrandAmount: billAmount,
            MerchantId: merchant.MerchantId,
            StampUseCount: 0,
            StaffName: staffName,
            StaffPassword: this.staffPassword,
          });
        }),
        // 2. Re-check balance after CashSpend
        switchMap(() =>
          this.posApi.getMemberDetails(phone).pipe(catchError(() => of(null)))
        ),
        // 3. Only call AssignPoint if CashSpend did not already grant the points
        switchMap((afterSpendDetails) => {
          const pointsAfterSpend = Number(afterSpendDetails?.Point ?? pointsBefore);
          const alreadyAdded = Math.max(0, pointsAfterSpend - pointsBefore);
          const remainingToAdd = Math.max(0, expectedPoints - alreadyAdded);

          if (remainingToAdd <= 0) {
            return of({ finalPoints: pointsAfterSpend, addedPoints: alreadyAdded });
          }

          return this.posApi
            .assignPoint({
              PhoneNumber: phone,
              Point: remainingToAdd,
              MerchantId: merchant.MerchantId,
              Description: `Purchase RM${billAmount.toFixed(2)}`,
              StaffName: staffName,
              StaffPassword: this.staffPassword,
            })
            .pipe(
              switchMap(() =>
                this.posApi
                  .getMemberDetails(phone)
                  .pipe(catchError(() => of(null)))
              ),
              switchMap((finalDetails) => {
                const finalPoints = Number(
                  finalDetails?.Point ?? pointsAfterSpend + remainingToAdd
                );
                return of({
                  finalPoints,
                  addedPoints: alreadyAdded + remainingToAdd,
                });
              })
            );
        }),
        finalize(() => {
          this.isLoading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: async ({ finalPoints, addedPoints }) => {
          this.posSession.updateCustomerPoints(finalPoints);
          this.staffPassword = '';
          this.cdr.detectChanges();
          const toast = await this.toastCtrl.create({
            message: `${addedPoints} points added. New total: ${finalPoints} points.`,
            duration: 3000,
            color: 'success',
            position: 'top',
          });
          await toast.present();
          this.router.navigate(['/transactions']);
        },
        error: () => {
          this.errorMessage =
            'Could not record sale or add points. Please verify the staff password and try again.';
          this.cdr.detectChanges();
        },
      });
  }
}
