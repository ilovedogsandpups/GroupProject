import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';
import { finalize } from 'rxjs/operators';
import {
  MemberDetails,
  VoucherItem,
  VoucherQrPayload,
} from '../../core/models/pos.models';
import { PosApiService } from '../../core/services/pos-api.service';
import { PosSessionService } from '../../core/services/pos-session.service';
import { QrScannerService } from '../../core/services/qr-scanner.service';

@Component({
  selector: 'app-vouchers',
  templateUrl: './vouchers.page.html',
  styleUrls: ['./vouchers.page.scss'],
  standalone: false,
})
export class VouchersPage implements OnInit {
  customer: MemberDetails | null = null;
  vouchers: VoucherItem[] = [];
  isLoading = false;
  isSubmitting = false;
  errorMessage = '';

  constructor(
    private readonly posApi: PosApiService,
    private readonly posSession: PosSessionService,
    private readonly qrScanner: QrScannerService,
    private readonly alertCtrl: AlertController,
    private readonly toastCtrl: ToastController,
    private readonly router: Router,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.customer = this.posSession.customer;
    if (!this.customer?.PhoneNumber) {
      this.router.navigate(['/find-customer'], { replaceUrl: true });
      return;
    }
    this.loadVouchers();
  }

  get customerInitial(): string {
    return (this.customer?.Name || '?').trim().charAt(0).toUpperCase();
  }

  loadVouchers(): void {
    const phone = this.customer?.PhoneNumber;
    if (!phone) return;

    this.isLoading = true;
    this.errorMessage = '';

    this.posApi
      .getVouchersByPhone(phone)
      .pipe(
        finalize(() => {
          this.isLoading = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: (list) => {
          this.vouchers = Array.isArray(list) ? list : [];
          this.cdr.detectChanges();
        },
        error: () => {
          this.errorMessage = 'Failed to load vouchers.';
          this.vouchers = [];
          this.cdr.detectChanges();
        },
      });
  }

  isExpired(voucher: VoucherItem): boolean {
    if (!voucher.ExpireDate) {
      return false;
    }
    const expiry = new Date(voucher.ExpireDate);
    if (isNaN(expiry.getTime())) {
      return false;
    }
    return expiry.getTime() < Date.now();
  }

  async onSelectVoucher(voucher: VoucherItem): Promise<void> {
    if (this.isSubmitting) return;

    if (this.isExpired(voucher)) {
      const toast = await this.toastCtrl.create({
        message: 'This voucher has expired and cannot be used.',
        duration: 2500,
        color: 'danger',
        position: 'top',
      });
      await toast.present();
      return;
    }

    const alert = await this.alertCtrl.create({
      header: 'Redeem Voucher',
      message: `Redeem "${voucher.Name || voucher.Title || 'Voucher'}" for ${
        this.customer?.Name || this.customer?.PhoneNumber
      }?`,
      inputs: [
        {
          name: 'staffName',
          type: 'text',
          placeholder: 'Staff name',
        },
        {
          name: 'staffPassword',
          type: 'password',
          placeholder: 'Staff password',
        },
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Confirm',
          handler: (data) => {
            if (!data?.staffName?.trim() || !data?.staffPassword?.trim()) {
              return false;
            }
            this.recordVoucher(
              voucher,
              data.staffName.trim(),
              data.staffPassword.trim()
            );
            return true;
          },
        },
      ],
    });

    await alert.present();
  }

  private recordVoucher(
    voucher: VoucherItem,
    staffName: string,
    staffPassword: string
  ): void {
    const phone = this.customer?.PhoneNumber;
    const merchant = this.posSession.merchant;
    const rewardId = voucher.RewardId || String(voucher.Id ?? '');
    if (!phone || !merchant || !rewardId) return;

    this.isSubmitting = true;
    this.errorMessage = '';

    this.posApi
      .scanReward({
        Reward_Id: rewardId,
        Merchant_Id: merchant.MerchantId,
        PhoneNumber: phone,
        ReferenceNumber: `VCH-${Date.now()}`,
        StaffName: staffName,
        StaffPassword: staffPassword,
      })
      .pipe(
        finalize(() => {
          this.isSubmitting = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: async () => {
          const toast = await this.toastCtrl.create({
            message: `Voucher "${voucher.Name || voucher.Title || rewardId}" redeemed.`,
            duration: 3000,
            color: 'success',
            position: 'top',
          });
          await toast.present();
          this.loadVouchers();
        },
        error: () => {
          this.errorMessage =
            'Could not record voucher. Please check the staff password and try again.';
          this.cdr.detectChanges();
        },
      });
  }

  async onScanVoucherQr(): Promise<void> {
    if (this.isSubmitting) return;
    this.errorMessage = '';

    try {
      const voucher = await this.qrScanner.scanVoucherQr();
      await this.confirmScannedVoucher(voucher);
    } catch (err: unknown) {
      this.errorMessage =
        err instanceof Error ? err.message : 'Unable to scan voucher QR code.';
      this.cdr.detectChanges();
    }
  }

  private async confirmScannedVoucher(voucher: VoucherQrPayload): Promise<void> {
    const itemType = voucher.type === 'reward' ? 'Reward' : 'Voucher';
    const itemLabel = voucher.VoucherName || voucher.Name || voucher.Reward_Id;
    const alert = await this.alertCtrl.create({
      header: `Redeem ${itemType}`,
      message: `Redeem "${itemLabel}" (${voucher.ReferenceNumber}) for ${voucher.PhoneNumber}?`,
      inputs: [
        {
          name: 'staffName',
          type: 'text',
          placeholder: 'Staff name',
        },
        {
          name: 'staffPassword',
          type: 'password',
          placeholder: 'Staff password',
        },
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Redeem',
          handler: (data) => {
            if (!data?.staffName?.trim() || !data?.staffPassword?.trim()) {
              return false;
            }
            this.redeemScannedVoucher(
              voucher,
              data.staffName.trim(),
              data.staffPassword.trim()
            );
            return true;
          },
        },
      ],
    });

    await alert.present();
  }

  private redeemScannedVoucher(
    voucher: VoucherQrPayload,
    staffName: string,
    staffPassword: string
  ): void {
    const merchant = this.posSession.merchant;
    if (!merchant) return;

    const itemType = voucher.type === 'reward' ? 'Reward' : 'Voucher';
    const itemLabel = voucher.VoucherName || voucher.Name || voucher.Reward_Id;

    this.isSubmitting = true;
    this.errorMessage = '';

    this.posApi
      .scanReward({
        Reward_Id: voucher.Reward_Id,
        Merchant_Id: merchant.MerchantId,
        PhoneNumber: voucher.PhoneNumber,
        ReferenceNumber: voucher.ReferenceNumber,
        StaffName: staffName,
        StaffPassword: staffPassword,
      })
      .pipe(
        finalize(() => {
          this.isSubmitting = false;
          this.cdr.detectChanges();
        })
      )
      .subscribe({
        next: async () => {
          const toast = await this.toastCtrl.create({
            message: `${itemType} "${itemLabel}" redeemed.`,
            duration: 3000,
            color: 'success',
            position: 'top',
          });
          await toast.present();
          this.loadVouchers();
          if (this.customer?.PhoneNumber === voucher.PhoneNumber) {
            this.posApi.getMemberDetails(voucher.PhoneNumber).subscribe({
              next: (details) => {
                if (details) {
                  this.customer = {
                    ...this.customer,
                    ...details,
                    PhoneNumber: details.PhoneNumber || voucher.PhoneNumber,
                  };
                  this.posSession.setCustomer(this.customer);
                  this.cdr.detectChanges();
                }
              },
            });
          }
        },
        error: () => {
          this.errorMessage = `Could not redeem ${itemType.toLowerCase()}. Please check the QR code or staff password and try again.`;
          this.cdr.detectChanges();
        },
      });
  }

  goToTransactions(): void {
    this.router.navigate(['/transactions']);
  }
}
