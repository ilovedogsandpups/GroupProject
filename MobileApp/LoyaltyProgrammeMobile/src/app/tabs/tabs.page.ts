import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Subscription } from 'rxjs';
import { LoyaltyService } from '../services/loyalty.service';
import { Unlock } from '../services/unlock';

const QR_REFRESH_SECONDS = 120;

@Component({
  selector: 'app-tabs',
  templateUrl: './tabs.page.html',
  styleUrls: ['./tabs.page.scss'],
  standalone: false,
})
export class TabsPage implements OnInit, OnDestroy {
  private readonly loyaltyService = inject(LoyaltyService);
  private readonly unlock = inject(Unlock);
  private readonly cdr = inject(ChangeDetectorRef);

  selected = 'home';
  IsSheetOpen = false;
  phoneNumber = '';
  qrToken = '';
  qrDataUrl = '';
  countdown = QR_REFRESH_SECONDS;
  isExpired = false;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private qrTriggerSub?: Subscription;

  ngOnInit(): void {
    this.qrTriggerSub = this.unlock.openQrSheet$.subscribe(() => {
      this.openQrSheet();
    });
  }

  get formattedCountdown(): string {
    const mins = Math.floor(this.countdown / 60);
    const secs = this.countdown % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  get progressPercent(): number {
    return (this.countdown / QR_REFRESH_SECONDS) * 100;
  }

  async openQrSheet(): Promise<void> {
    const verified = await this.unlock.verifyForQr();
    if (!verified) {
      return;
    }
    document.body.classList.add('qr-modal-open');
    this.IsSheetOpen = true;
    this.regenerateQrCode();
  }

  closeQrSheet(): void {
    this.IsSheetOpen = false;
    document.body.classList.remove('qr-modal-open');
    this.stopTimer();
    this.cdr.detectChanges();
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
    document.body.classList.remove('qr-modal-open');
    this.qrTriggerSub?.unsubscribe();
    this.stopTimer();
  }
}
