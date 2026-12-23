import { Location } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { App } from '@capacitor/app';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import { ModalController, NavController, ToastController } from '@ionic/angular/lazy';
import { AuthService } from './services/auth.service';

const DOUBLE_BACK_EXIT_MS = 2000;

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly modalCtrl = inject(ModalController);
  private readonly navCtrl = inject(NavController);
  private readonly toastCtrl = inject(ToastController);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private backListener?: PluginListenerHandle;
  private lastBackPress = 0;

  ngOnInit(): void {
    this.authService.ensureAppToken().subscribe({
      error: () => {
        // Token will also be requested on login/register if offline at startup
      },
    });
    this.registerHardwareBackButton();
  }

  private async registerHardwareBackButton(): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
      return;
    }

    const subPages = new Set([
      '/register',
      '/tier-level',
      '/notifications',
      '/settings',
      '/edit-profile',
      '/tabs/qr-code',
      '/qr-code',
    ]);

    this.backListener = await App.addListener('backButton', async ({ canGoBack }) => {
      // Press back once to close any open popup/modal (including Tabbar QR bottom sheet)
      const topModal = await this.modalCtrl.getTop();
      if (topModal) {
        await topModal.dismiss();
        return;
      }

      const currentUrl = this.router.url.split('?')[0];

      // Press back once on QR code page or sub-pages to return to previous page
      if (subPages.has(currentUrl)) {
        if (canGoBack) {
          this.location.back();
        } else {
          this.navCtrl.navigateBack('/tabs/home');
        }
        return;
      }

      // Main tabs & login require pressing/swiping back twice within 2s to quit
      const now = Date.now();
      if (now - this.lastBackPress < DOUBLE_BACK_EXIT_MS) {
        await App.exitApp();
        return;
      }

      this.lastBackPress = now;
      const toast = await this.toastCtrl.create({
        message: 'Press or swipe back again to quit',
        duration: DOUBLE_BACK_EXIT_MS,
        position: 'bottom',
        color: 'dark',
      });
      await toast.present();
    });
  }

  ngOnDestroy(): void {
    this.backListener?.remove();
  }
}
