import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { NavController, RefresherCustomEvent, ToastController } from '@ionic/angular/lazy';
import { Subscription, forkJoin } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { LoyaltyService, MemberDetailsModel } from '../services/loyalty.service';
import { Unlock } from '../services/unlock';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  styleUrls: ['./profile.page.scss'],
  standalone: false,
})
export class ProfilePage implements OnInit, OnDestroy {
  private readonly loyaltyService = inject(LoyaltyService);
  private readonly authService = inject(AuthService);
  private readonly unlock = inject(Unlock);
  private readonly router = inject(Router);
  private readonly navCtrl = inject(NavController);
  private readonly toastCtrl = inject(ToastController);
  private readonly cdr = inject(ChangeDetectorRef);

  member: MemberDetailsModel | null = null;
  tierExp = 0;
  miniQrDataUrl = '';
  isLoading = true;
  isLogoutModalOpen = false;
  private updatesSub?: Subscription;

  get displayName(): string {
    return this.member?.Name?.trim() || 'Member';
  }

  get displayEmail(): string {
    return this.member?.Email?.trim() || '-';
  }

  get displayPhone(): string {
    return this.member?.PhoneNumber?.trim() || this.loyaltyService.getMemberPhone() || '-';
  }

  get displayBirthday(): string {
    return this.member?.BirthDate?.trim() || 'Not set';
  }

  get points(): number {
    return this.member?.Point ?? 0;
  }

  get currentTier(): string {
    const apiTier = this.member?.Tier?.trim();
    const knownTiers = new Set(['beginner', 'medium', 'gold', 'platinum']);
    if (apiTier && knownTiers.has(apiTier.toLowerCase())) {
      return apiTier;
    }
    if (this.tierExp >= 5000) return 'Platinum';
    if (this.tierExp >= 2000) return 'Gold';
    if (this.tierExp >= 1000) return 'Medium';
    return 'Beginner';
  }

  get nextTierTarget(): number {
    if (this.tierExp >= 5000) return 5000;
    if (this.tierExp >= 2000) return 5000;
    if (this.tierExp >= 1000) return 2000;
    return 1000;
  }

  get nextTierName(): string {
    if (this.tierExp >= 5000) return 'Platinum';
    if (this.tierExp >= 2000) return 'Platinum';
    if (this.tierExp >= 1000) return 'Gold';
    return 'Medium';
  }

  get pointsToNext(): number {
    return Math.max(0, this.nextTierTarget - this.tierExp);
  }

  get tierProgressPercent(): number {
    return Math.min(100, Math.round((this.tierExp / this.nextTierTarget) * 100));
  }

  get referralCode(): string {
    return this.member?.ReferralCode?.trim().toUpperCase() || '';
  }

  get referralChars(): string[] {
    return this.referralCode ? this.referralCode.split('') : [];
  }

  get avatarUrl(): string | null {
    return this.loyaltyService.resolveApiImageUrl(
      this.member?.Image,
      this.member?.ImageByte
    );
  }

  ngOnInit(): void {
    this.loadProfile();
    this.updatesSub = this.loyaltyService.updates$.subscribe(() => {
      this.loadProfile();
      this.cdr.detectChanges();
    });
  }

  ionViewWillEnter(): void {
    this.loadProfile();
  }

  ngOnDestroy(): void {
    this.updatesSub?.unsubscribe();
  }

  async loadProfile(done?: () => void): Promise<void> {
    const phone = this.loyaltyService.getMemberPhone();
    if (phone) {
      this.miniQrDataUrl = await this.loyaltyService.generateQrDataUrl(phone);
      this.cdr.detectChanges();
    } else {
      this.miniQrDataUrl = '';
    }

    if (!phone) {
      this.isLoading = false;
      this.cdr.detectChanges();
      done?.();
      return;
    }

    forkJoin({
      member: this.loyaltyService.getMemberDetails(phone),
      exp: this.loyaltyService.getTierExp(phone),
    }).subscribe({
      next: ({ member, exp }) => {
        this.member = member;
        this.tierExp = exp;
        this.isLoading = false;
        this.cdr.detectChanges();
        done?.();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
        done?.();
      },
    });
  }

  handleRefresh(event: RefresherCustomEvent): void {
    this.loadProfile(() => event.target.complete());
  }

  openQrCode(): void {
    this.unlock.requestOpenQrSheet();
  }

  openEditProfile(): void {
    this.navCtrl.navigateForward('/edit-profile');
  }

  openSettings(): void {
    this.router.navigateByUrl('/settings');
  }

  openTierLevel(): void {
    this.router.navigateByUrl('/tier-level');
  }

  openNotifications(): void {
    this.router.navigateByUrl('/notifications');
  }

  openVouchers(): void {
    this.router.navigate(['/tabs/vouchers'], { queryParams: { tab: 'vouchers' } });
  }

  openRewards(): void {
    this.router.navigate(['/tabs/vouchers'], { queryParams: { tab: 'rewards' } });
  }

  openHistory(): void {
    this.router.navigateByUrl('/tabs/transactions');
  }

  async copyReferralCode(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.referralCode);
      await this.showToast(`Referral code ${this.referralCode} copied!`);
    } catch {
      await this.showToast(`Referral code: ${this.referralCode}`);
    }
  }

  async shareReferralCode(): Promise<void> {
    const text = `Join our Loyalty Programme using my referral code ${this.referralCode} to earn bonus points & rewards!`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Loyalty Referral Code', text });
        return;
      } catch {
        // User dismissed share sheet; fall back to copy
      }
    }
    await this.copyReferralCode();
  }

  async showInfoToast(message: string): Promise<void> {
    await this.showToast(message);
  }

  openLogoutConfirm(): void {
    this.isLogoutModalOpen = true;
    this.cdr.detectChanges();
  }

  closeLogoutConfirm(): void {
    this.isLogoutModalOpen = false;
    this.cdr.detectChanges();
  }

  confirmLogout(): void {
    this.isLogoutModalOpen = false;
    this.authService.logout();
    this.loyaltyService.clearMemberSession();
    this.router.navigateByUrl('/login', { replaceUrl: true });
    this.cdr.detectChanges();
  }

  private async showToast(message: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2000,
      position: 'bottom',
      color: 'dark',
    });
    await toast.present();
  }
}
