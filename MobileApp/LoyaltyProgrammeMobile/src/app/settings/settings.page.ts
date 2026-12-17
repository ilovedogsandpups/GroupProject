import { Location } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { NavController, ToggleCustomEvent } from '@ionic/angular/lazy';
import { Unlock } from '../services/unlock';

@Component({
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
  standalone: false,
})
export class SettingsPage implements OnInit {
  private readonly unlock = inject(Unlock);
  private readonly location = inject(Location);
  private readonly navCtrl = inject(NavController);
  private readonly cdr = inject(ChangeDetectorRef);

  biometricEnabled = true;

  ngOnInit(): void {
    this.biometricEnabled = this.unlock.isBiometricEnabled();
  }

  ionViewWillEnter(): void {
    this.biometricEnabled = this.unlock.isBiometricEnabled();
    this.cdr.detectChanges();
  }

  onBiometricToggle(event: ToggleCustomEvent): void {
    this.biometricEnabled = event.detail.checked;
    this.unlock.setBiometricEnabled(this.biometricEnabled);
    this.cdr.detectChanges();
  }

  goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
    } else {
      this.navCtrl.navigateBack('/tabs/profile');
    }
  }
}
