import { Injectable, inject } from '@angular/core';
import { BiometricAuth } from '@aparajita/capacitor-biometric-auth';
import { Capacitor } from '@capacitor/core';
import { ToastController } from '@ionic/angular/lazy';
import { Subject } from 'rxjs';
import { SessionService } from './session.service';

@Injectable({
  providedIn: 'root',
})
export class Unlock {
  private readonly session = inject(SessionService);
  private readonly toastCtrl = inject(ToastController);
  private readonly qrSheetTrigger$ = new Subject<void>();
  readonly openQrSheet$ = this.qrSheetTrigger$.asObservable();
  unlocked = false;

  requestOpenQrSheet(): void {
    this.qrSheetTrigger$.next();
  }

  isBiometricEnabled(): boolean {
    return this.session.isBiometricEnabled();
  }

  setBiometricEnabled(enabled: boolean): void {
    this.session.setBiometricEnabled(enabled);
  }

  /**
   * Verifies user identity via device biometrics before revealing a QR code.
   */
  async verifyForQr(): Promise<boolean> {
    if (!this.isBiometricEnabled()) {
      this.unlocked = true;
      return true;
    }

    if (!Capacitor.isNativePlatform()) {
      this.unlocked = true;
      return true;
    }

    try {
      const info = await BiometricAuth.checkBiometry();
      if (!info.isAvailable && !info.deviceIsSecure) {
        this.unlocked = true;
        return true;
      }

      await BiometricAuth.authenticate({
        reason: 'Verify your identity to show your QR Code',
        cancelTitle: 'Cancel',
        allowDeviceCredential: true,
      });

      this.unlocked = true;
      return true;
    } catch {
      this.unlocked = false;
      const toast = await this.toastCtrl.create({
        message: 'Biometric verification is required to view your QR code.',
        duration: 2200,
        position: 'bottom',
        color: 'dark',
      });
      await toast.present();
      return false;
    }
  }
}
