import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, of, switchMap, tap } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { LoyaltyService } from '../services/loyalty.service';

export type LoginMethod = 'email' | 'phone';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: false,
})
export class LoginPage {
  private readonly authService = inject(AuthService);
  private readonly loyaltyService = inject(LoyaltyService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  loginMethod: LoginMethod = 'email';
  identifier = '';
  password = '';
  showPassword = false;
  isLoading = false;
  errorMessage = '';

  get identifierLabel(): string {
    return this.loginMethod === 'phone' ? 'Phone Number' : 'Email';
  }

  get identifierPlaceholder(): string {
    return this.loginMethod === 'phone' ? '0123456789' : 'you@example.com';
  }

  get identifierType(): string {
    return this.loginMethod === 'phone' ? 'tel' : 'email';
  }

  get identifierIcon(): string {
    return this.loginMethod === 'phone' ? 'call-outline' : 'mail-outline';
  }

  onMethodChange(method: LoginMethod): void {
    this.loginMethod = method;
    this.identifier = '';
    this.errorMessage = '';
  }

  togglePassword(): void {
    this.showPassword = !this.showPassword;
  }

  onLogin(): void {
    this.errorMessage = '';
    const value = this.identifier.trim();

    if (!value || !this.password) {
      this.errorMessage = `Please enter both ${this.identifierLabel.toLowerCase()} and password.`;
      return;
    }

    this.isLoading = true;
    const request$: Observable<unknown> =
      this.loginMethod === 'phone'
        ? this.authService.memberLoginByPhone(value, this.password)
        : this.authService.memberLogin({
            Email: value,
            Password: this.password,
          });

    request$.subscribe({
      next: (res) => {
        const data = res as {
          SuccessToken?: string;
          token?: string;
          PhoneNumber?: string;
          phoneNumber?: string;
          status?: boolean;
          Status?: boolean;
          message?: string;
          Message?: string;
        } | null;

        if (
          data &&
          typeof data === 'object' &&
          (data.status === false || data.Status === false)
        ) {
          this.isLoading = false;
          this.errorMessage =
            data.message ||
            data.Message ||
            `Invalid ${this.identifierLabel.toLowerCase()} or password.`;
          this.cdr.detectChanges();
          return;
        }

        const token = data?.SuccessToken || data?.token;
        if (token) {
          this.authService.setToken(token);
        }

        const resolvedPhone =
          this.loginMethod === 'phone'
            ? value
            : data?.PhoneNumber || data?.phoneNumber || '';

        const loadProfile$ = resolvedPhone
          ? of(resolvedPhone).pipe(
              tap((phone) => this.loyaltyService.setMemberPhone(phone)),
              switchMap((phone) => this.loyaltyService.getMemberDetails(phone)),
              catchError(() => of(null))
            )
          : this.loyaltyService.loadMemberByEmail(value).pipe(
              switchMap((member) => {
                if (member?.PhoneNumber) {
                  return this.loyaltyService.getMemberDetails(member.PhoneNumber);
                }
                return of(member);
              }),
              catchError(() => of(null))
            );

        loadProfile$.subscribe((profile) => {
          this.isLoading = false;
          if (!profile && !this.loyaltyService.getMemberPhone()) {
            this.errorMessage = 'Could not load member profile from the server.';
            this.cdr.detectChanges();
            return;
          }
          this.router.navigateByUrl('/tabs', { replaceUrl: true });
          this.cdr.detectChanges();
        });
      },
      error: (err) => {
        this.isLoading = false;
        const body = err?.error;
        if (err?.status === 401) {
          this.errorMessage =
            'API Unauthorized (401): Unable to obtain a valid session token.';
        } else if (typeof body === 'string' && body.trim()) {
          this.errorMessage = body;
        } else {
          this.errorMessage =
            body?.message ||
            body?.title ||
            `Invalid ${this.identifierLabel.toLowerCase()} or password. Please try again.`;
        }
        this.cdr.detectChanges();
      },
    });
  }

  goToRegister(): void {
    this.router.navigateByUrl('/register');
  }
}
