import { Location } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { NavController, RefresherCustomEvent } from '@ionic/angular/lazy';
import { LoyaltyService, NotificationItem } from '../services/loyalty.service';

@Component({
  selector: 'app-notifications',
  templateUrl: './notifications.page.html',
  styleUrls: ['./notifications.page.scss'],
  standalone: false,
})
export class NotificationsPage implements OnInit {
  private readonly loyaltyService = inject(LoyaltyService);
  private readonly location = inject(Location);
  private readonly navCtrl = inject(NavController);
  private readonly cdr = inject(ChangeDetectorRef);

  notifications: NotificationItem[] = [];
  isLoading = true;

  ngOnInit(): void {
    this.loadNotifications();
  }

  ionViewWillEnter(): void {
    this.loadNotifications();
  }

  loadNotifications(done?: () => void): void {
    const phone = this.loyaltyService.getMemberPhone();
    this.loyaltyService.getNotifications(phone).subscribe({
      next: (items) => {
        this.notifications = items;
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

  markAllRead(): void {
    const phone = this.loyaltyService.getMemberPhone();
    this.loyaltyService.markAllNotificationsRead(phone).subscribe(() => {
      this.notifications = this.notifications.map((n) => ({ ...n, isRead: true }));
      this.cdr.detectChanges();
    });
  }

  handleRefresh(event: RefresherCustomEvent): void {
    this.loadNotifications(() => event.target.complete());
  }

  goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
    } else {
      this.navCtrl.navigateBack('/tabs/profile');
    }
  }
}
