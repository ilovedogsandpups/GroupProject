import { Location } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { NavController, RefresherCustomEvent } from '@ionic/angular/lazy';
import { Subscription, forkJoin } from 'rxjs';
import { LoyaltyService, MemberDetailsModel } from '../services/loyalty.service';

interface TierInfo {
  name: string;
  minPoints: number;
  maxPoints: number | null;
  perks: string[];
  color: string;
}

@Component({
  selector: 'app-tier-level',
  templateUrl: './tier-level.page.html',
  styleUrls: ['./tier-level.page.scss'],
  standalone: false,
})
export class TierLevelPage implements OnInit, OnDestroy {
  private readonly loyaltyService = inject(LoyaltyService);
  private readonly location = inject(Location);
  private readonly navCtrl = inject(NavController);
  private readonly cdr = inject(ChangeDetectorRef);

  member: MemberDetailsModel | null = null;
  tierExp = 0;
  isLoading = true;
  private updatesSub?: Subscription;

  readonly tiers: TierInfo[] = [
    {
      name: 'Beginner',
      minPoints: 0,
      maxPoints: 999,
      perks: ['Earn 1 point per RM1 spent', 'Birthday reward voucher'],
      color: '#168068',
    },
    {
      name: 'Medium',
      minPoints: 1000,
      maxPoints: 1999,
      perks: ['All Beginner perks', '1.2x bonus points on weekends', 'Free drink voucher monthly'],
      color: '#0f5c4d',
    },
    {
      name: 'Gold',
      minPoints: 2000,
      maxPoints: 4999,
      perks: ['All Medium perks', '1.5x bonus points', 'Priority queue & exclusive promos'],
      color: '#d97706',
    },
    {
      name: 'Platinum',
      minPoints: 5000,
      maxPoints: null,
      perks: ['All Gold perks', '2x points on all orders', 'VIP dining invitations'],
      color: '#064e3b',
    },
  ];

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

  get progressPercent(): number {
    return Math.min(100, Math.round((this.tierExp / this.nextTierTarget) * 100));
  }

  ngOnInit(): void {
    this.loadMember();
    this.updatesSub = this.loyaltyService.updates$.subscribe(() => {
      this.loadMember();
      this.cdr.detectChanges();
    });
  }

  ionViewWillEnter(): void {
    this.loadMember();
  }

  ngOnDestroy(): void {
    this.updatesSub?.unsubscribe();
  }

  loadMember(done?: () => void): void {
    const phone = this.loyaltyService.getMemberPhone();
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
    this.loadMember(() => event.target.complete());
  }

  isTierUnlocked(tier: TierInfo): boolean {
    return this.tierExp >= tier.minPoints;
  }

  goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
    } else {
      this.navCtrl.navigateBack('/tabs/profile');
    }
  }
}
