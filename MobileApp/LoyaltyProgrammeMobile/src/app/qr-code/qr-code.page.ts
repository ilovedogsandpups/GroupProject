import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { LoyaltyService } from '../services/loyalty.service';
import { Unlock } from '../services/unlock';

const QR_REFRESH_SECONDS = 120;

@Component({
  selector: 'app-qr-code',
  templateUrl: './qr-code.page.html',
  styleUrls: ['./qr-code.page.scss'],
  standalone: false,
})
export class QrCodePage implements OnInit, OnDestroy {
  private readonly loyaltyService = inject(LoyaltyService);
  private readonly unlock = inject(Unlock);
  private readonly cdr = inject(ChangeDetectorRef);

  phoneNumber = '';
  qrToken = '';
  qrDataUrl = '';
  countdown = QR_REFRESH_SECONDS;
  isExpired = false;
  isLocked = false;
  private timerId: ReturnType<typeof setInterval> | null = null;

  get formattedCountdown(): string {
    const mins = Math.floor(this.countdown / 60);
    const secs = this.countdown % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  get progressPercent(): number {
    return (this.countdown / QR_REFRESH_SECONDS) * 100;
  }

  ngOnInit(): void {
    this.ensureVerifiedAndLoad();
  }

  ionViewWillEnter(): void {
    if (this.isLocked || this.isExpired || !this.qrDataUrl) {
      this.ensureVerifiedAndLoad();
    }
  }

  async ensureVerifiedAndLoad(): Promise<void> {
    const preVerified = Boolean(history.state?.biometricVerified);
    const verified = preVerified ? true : await this.unlock.verifyForQr();
    if (!verified) {
      this.isLocked = true;
      this.stopTimer();
      this.cdr.detectChanges();
      return;
    }
    this.isLocked = false;
    await this.regenerateQrCode();
  }

  async regenerateQrCode(): Promise<void> {
    const { phoneNumber, token, payload } = this.loyaltyService.generateUniqueQrPayload();
    this.phoneNumber = phoneNumber;
    this.qrToken = token;
    this.isExpired = false;
    this.countdown = QR_REFRESH_SECONDS;
    this.qrDataUrl = await this.loyaltyService.generateQrDataUrl(payload);
    this.startTimer();
    this.cdr.detectChanges();
  }

  private startTimer(): void {
    this.stopTimer();
    this.timerId = setInterval(() => {
      if (this.countdown > 1) {
        this.countdown -= 1;
      } else {
        this.countdown = 0;
        this.isExpired = true;
        this.stopTimer();
      }
      this.cdr.detectChanges();
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  ngOnDestroy(): void {
    this.stopTimer();
  }
}
