import { Location } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { ActionSheetController, NavController, ToastController } from '@ionic/angular/lazy';
import { switchMap } from 'rxjs';
import { LoyaltyService } from '../services/loyalty.service';

@Component({
  selector: 'app-edit-profile',
  templateUrl: './edit-profile.page.html',
  styleUrls: ['./edit-profile.page.scss'],
  standalone: false,
})
export class EditProfilePage implements OnInit {
  private readonly loyaltyService = inject(LoyaltyService);
  private readonly actionSheetCtrl = inject(ActionSheetController);
  private readonly toastCtrl = inject(ToastController);
  private readonly location = inject(Location);
  private readonly navCtrl = inject(NavController);
  private readonly cdr = inject(ChangeDetectorRef);

  name = '';
  email = '';
  phoneNumber = '';
  birthday = '';
  imagePreview = '';
  imageByte = '';
  isLoading = true;
  isSaving = false;
  errorMessage = '';

  ngOnInit(): void {
    this.loadProfile();
  }

  ionViewWillEnter(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    const phone = this.loyaltyService.getMemberPhone();
    this.loyaltyService.getMemberDetails(phone).subscribe({
      next: (member) => {
        if (member) {
          this.name = member.Name || '';
          this.email = member.Email || '';
          this.phoneNumber = member.PhoneNumber || phone;
          this.birthday = member.BirthDate || '';
          this.imagePreview =
            this.loyaltyService.resolveApiImageUrl(member.Image, member.ImageByte) || '';
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      },
    });
  }

  async pickPhotoOptions(): Promise<void> {
    const sheet = await this.actionSheetCtrl.create({
      header: 'Profile Photo',
      buttons: [
        {
          text: 'Take Photo',
          icon: 'camera-outline',
          handler: () => {
            this.capturePhoto(CameraSource.Camera);
          },
        },
        {
          text: 'Choose from Gallery',
          icon: 'images-outline',
          handler: () => {
            this.capturePhoto(CameraSource.Photos);
          },
        },
        {
          text: 'Cancel',
          icon: 'close-outline',
          role: 'cancel',
        },
      ],
    });
    await sheet.present();
  }

  async capturePhoto(source: CameraSource): Promise<void> {
    try {
      const photo = await Camera.getPhoto({
        quality: 90,
        resultType: CameraResultType.DataUrl,
        source,
      });
      if (photo.dataUrl) {
        this.imagePreview = photo.dataUrl;
        const base64Index = photo.dataUrl.indexOf(',');
        this.imageByte =
          base64Index >= 0 ? photo.dataUrl.slice(base64Index + 1) : photo.dataUrl;
      }
      this.cdr.detectChanges();
    } catch {
      // User cancelled camera/gallery
    }
  }

  saveProfile(): void {
    this.errorMessage = '';
    if (!this.name.trim() || !this.email.trim()) {
      this.errorMessage = 'Name and Email are required.';
      return;
    }

    this.isSaving = true;
    const queryPhone = this.loyaltyService.getApiPhoneQuery(this.phoneNumber);

    this.loyaltyService
      .editMemberProfile({
        PhoneNumber: queryPhone,
        UserName: this.name.trim(),
        Email: this.email.trim(),
        Birthday: this.birthday || '',
        ImageByte: this.imageByte || '',
      })
      .pipe(switchMap(() => this.loyaltyService.getMemberDetails(queryPhone)))
      .subscribe({
        next: async () => {
          this.isSaving = false;
          this.cdr.detectChanges();
          const toast = await this.toastCtrl.create({
            message: 'Profile updated successfully!',
            duration: 2000,
            position: 'bottom',
            color: 'dark',
          });
          await toast.present();
          this.goBack();
        },
        error: (err) => {
          this.isSaving = false;
          this.errorMessage =
            err?.error?.message || err?.error?.title || 'Could not update profile.';
          this.cdr.detectChanges();
        },
      });
  }

  goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
    } else {
      this.navCtrl.navigateBack('/tabs/profile');
    }
  }
}
