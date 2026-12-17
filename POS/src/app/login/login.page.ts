import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { JwtAuthService } from '../core/services/jwt-auth.service';
import { PosApiService } from '../core/services/pos-api.service';
import { PosSessionService } from '../core/services/pos-session.service';
import { MerchantProfile } from '../core/models/pos.models';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: false,
})
export class LoginPage implements OnInit {
  // Step 1: Manager / API JWT login; Step 2: Cashier / Merchant login (P1)
  step: 1 | 2 = 1;

  // Step 1 fields
  apiUserName = '';
  apiPassword = '';

  // Step 2 fields
  merchantId = '';
  merchantPassword = '';
  staffName = '';

  isLoading = false;
  errorMessage = '';
  successMessage = '';

  constructor(
    private readonly jwtAuth: JwtAuthService,
    private readonly posApi: PosApiService,
    private readonly posSession: PosSessionService,
    private readonly router: Router,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    if (this.jwtAuth.hasToken()) {
      this.step = 2;
    }
  }

  onManagerLogin(): void {
    this.errorMessage = '';
    this.successMessage = '';

    if (!this.apiUserName.trim() || !this.apiPassword) {
      this.errorMessage = 'Please enter both API username and password.';
      return;
    }

    this.isLoading = true;
    this.cdr.detectChanges();
    this.jwtAuth
      .loginApi(this.apiUserName.trim(), this.apiPassword)
      .pipe(
        finalize(() => {
          this.isLoading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: () => {
          this.apiPassword = '';
          this.successMessage = 'API authenticated. Please sign in as cashier/merchant.';
          this.step = 2;
          this.cdr.detectChanges();
        },
        error: (err: unknown) => {
          console.error('Manager API login error:', err);
          const status = (err as { status?: number })?.status;
          if (status === 0) {
            this.errorMessage =
              'Network/CORS error reaching the API. Check browser console.';
          } else {
            this.errorMessage =
              'Invalid manager/API credentials. Please try again.';
          }
          this.cdr.detectChanges();
        },
      });
  }

  onMerchantLogin(): void {
    this.errorMessage = '';
    this.successMessage = '';

    const trimmedMerchantId = this.merchantId.trim();
    if (!trimmedMerchantId || !this.merchantPassword) {
      this.errorMessage = 'Please enter both Merchant ID and password.';
      return;
    }

    this.isLoading = true;
    this.cdr.detectChanges();
    this.posApi
      .merchantLogin({
        MerchantId: trimmedMerchantId,
        Password: this.merchantPassword,
      })
      .pipe(
        finalize(() => {
          this.isLoading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (res: unknown) => {
          const profile = this.parseMerchantProfile(res, trimmedMerchantId);
          if (!profile) {
            this.errorMessage = 'Invalid Merchant ID or password.';
            this.cdr.detectChanges();
            return;
          }
          this.posSession.setMerchant(profile);
          this.merchantPassword = '';
          this.router.navigate(['/find-customer'], { replaceUrl: true });
        },
        error: () => {
          this.errorMessage = 'Merchant login failed. Please check your credentials.';
          this.cdr.detectChanges();
        },
      });
  }

  backToManagerLogin(): void {
    this.jwtAuth.clear();
    this.posSession.clearAll();
    this.errorMessage = '';
    this.successMessage = '';
    this.step = 1;
  }

  private parseMerchantProfile(
    res: unknown,
    fallbackMerchantId: string
  ): MerchantProfile | null {
    if (!res) {
      return null;
    }
    if (typeof res === 'string') {
      const lower = res.toLowerCase();
      if (lower.includes('fail') || lower.includes('invalid') || lower.includes('not found')) {
        return null;
      }
      return {
        MerchantId: fallbackMerchantId,
        MerchantName: fallbackMerchantId,
        StaffName: this.staffName.trim() || 'Cashier',
      };
    }

    const data = Array.isArray(res) ? res[0] : (res as Record<string, unknown>);
    if (!data || typeof data !== 'object') {
      return null;
    }

    const record = data as Record<string, unknown>;
    const status = String(record['Status'] ?? record['status'] ?? '').toLowerCase();
    if (status === 'fail' || status === 'error') {
      return null;
    }

    return {
      MerchantId: String(record['MerchantId'] ?? record['merchantId'] ?? fallbackMerchantId),
      MerchantName: String(
        record['MerchantName'] ?? record['merchantName'] ?? fallbackMerchantId
      ),
      StaffName: this.staffName.trim() || 'Cashier',
    };
  }
}
