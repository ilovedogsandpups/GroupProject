import { ChangeDetectorRef, Component } from '@angular/core';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { MemberDetails } from '../../core/models/pos.models';
import { JwtAuthService } from '../../core/services/jwt-auth.service';
import { PosApiService } from '../../core/services/pos-api.service';
import { PosSessionService } from '../../core/services/pos-session.service';
import { QrScannerService } from '../../core/services/qr-scanner.service';

@Component({
  selector: 'app-find-customer',
  templateUrl: './find-customer.page.html',
  styleUrls: ['./find-customer.page.scss'],
  standalone: false,
})
export class FindCustomerPage {
  phoneInput = '';
  isLoading = false;
  errorMessage = '';
  foundCustomer: MemberDetails | null = null;

  constructor(
    private readonly posApi: PosApiService,
    private readonly posSession: PosSessionService,
    private readonly jwtAuth: JwtAuthService,
    private readonly qrScanner: QrScannerService,
    private readonly router: Router,
    private readonly cdr: ChangeDetectorRef
  ) {
    this.foundCustomer = this.posSession.customer;
  }

  get merchantName(): string {
    return this.posSession.merchant?.MerchantName || this.posSession.merchant?.MerchantId || 'Cashier POS';
  }

  get customerInitial(): string {
    return (this.foundCustomer?.Name || '?').trim().charAt(0).toUpperCase();
  }

  async onScanQrCode(): Promise<void> {
    this.errorMessage = '';
    this.isLoading = true;
    try {
      const scannedPhone = await this.qrScanner.scanQrCode();
      this.phoneInput = scannedPhone;
      this.lookupByScan(scannedPhone);
    } catch (err: unknown) {
      this.isLoading = false;
      this.errorMessage =
        err instanceof Error ? err.message : 'Unable to scan QR code.';
      this.cdr.detectChanges();
    }
  }

  onFindByPhone(): void {
    this.errorMessage = '';
    const phone = this.phoneInput.trim();
    if (!phone) {
      this.errorMessage = 'Please enter a phone number.';
      return;
    }

    this.isLoading = true;
    this.foundCustomer = null;

    this.posApi
      .findMemberByPhone(phone)
      .pipe(
        switchMap((member) => {
          if (!member || (!member.Name && !member.PhoneNumber)) {
            return of(null);
          }
          return this.posApi.getMemberDetails(member.PhoneNumber || phone).pipe(
            catchError(() => of(member as MemberDetails))
          );
        }),
        finalize(() => {
          this.isLoading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (details) => {
          if (!details || (!details.Name && !details.PhoneNumber)) {
            this.errorMessage = 'Customer not found';
            this.posSession.clearCustomer();
            this.cdr.detectChanges();
            return;
          }
          this.foundCustomer = {
            ...details,
            PhoneNumber: details.PhoneNumber || phone,
          };
          this.posSession.setCustomer(this.foundCustomer);
          this.cdr.detectChanges();
        },
        error: () => {
          this.errorMessage = 'Customer not found';
          this.posSession.clearCustomer();
          this.cdr.detectChanges();
        },
      });
  }

  selectForSale(): void {
    if (!this.foundCustomer) return;
    this.posSession.setCustomer(this.foundCustomer);
    this.router.navigate(['/sale-points']);
  }

  openVouchers(): void {
    if (!this.foundCustomer) return;
    this.posSession.setCustomer(this.foundCustomer);
    this.router.navigate(['/vouchers']);
  }

  openTransactions(): void {
    if (!this.foundCustomer) return;
    this.posSession.setCustomer(this.foundCustomer);
    this.router.navigate(['/transactions']);
  }

  onLogout(): void {
    this.jwtAuth.clear();
    this.posSession.clearAll();
    this.router.navigate(['/login'], { replaceUrl: true });
  }

  private lookupByScan(phone: string): void {
    this.posApi
      .scanGetMemberDetails(phone)
      .pipe(
        switchMap((scanned: unknown) => {
          const fallback = this.normalizeMember(scanned, phone);
          return this.posApi.getMemberDetails(phone).pipe(
            catchError(() => of(fallback))
          );
        }),
        finalize(() => {
          this.isLoading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (details) => {
          if (!details || (!details.Name && !details.PhoneNumber)) {
            this.errorMessage = 'Customer not found';
            this.posSession.clearCustomer();
            this.cdr.detectChanges();
            return;
          }
          this.foundCustomer = {
            ...details,
            PhoneNumber: details.PhoneNumber || phone,
          };
          this.posSession.setCustomer(this.foundCustomer);
          this.cdr.detectChanges();
        },
        error: () => {
          this.errorMessage = 'Customer not found';
          this.posSession.clearCustomer();
          this.cdr.detectChanges();
        },
      });
  }

  private normalizeMember(raw: unknown, phone: string): MemberDetails | null {
    if (!raw || typeof raw !== 'object') {
      return null;
    }
    const obj = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown>;
    if (!obj) {
      return null;
    }
    return {
      Name: String(obj['Name'] ?? obj['name'] ?? ''),
      PhoneNumber: String(obj['PhoneNumber'] ?? obj['phoneNumber'] ?? phone),
      Point: Number(obj['Point'] ?? obj['point'] ?? 0),
    };
  }
}
