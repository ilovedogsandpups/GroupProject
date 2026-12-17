import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { ActionSheetController } from '@ionic/angular/lazy';
import { AuthService, RegisterMemberParam } from '../services/auth.service';

@Component({
  selector: 'app-register',
  templateUrl: './register.page.html',
  styleUrls: ['./register.page.scss'],
  standalone: false,
})
export class RegisterPage {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly actionSheetCtrl = inject(ActionSheetController);

  name = '';
  email = '';
  phoneNumber = '';
  password = '';
  birthday = '';
  referralBy = '';
  emailSubscribe = true;
  imageName = '';
  imageByte = '';
  imagePreview = '';

  showPassword = false;
  isLoading = false;
  errorMessage = '';
  successMessage = '';

  togglePassword(): void {
    this.showPassword = !this.showPassword;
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
        this.imageName = `profile.${photo.format || 'jpeg'}`;
      }
      this.cdr.detectChanges();
    } catch {
      // User cancelled camera/gallery or permission was denied
    }
  }

  removeImage(): void {
    this.imageName = '';
    this.imageByte = '';
    this.imagePreview = '';
    this.cdr.detectChanges();
  }

  onRegister(): void {
    this.errorMessage = '';
    this.successMessage = '';

    if (!this.name.trim() || !this.email.trim() || !this.phoneNumber.trim() || !this.password) {
      this.errorMessage = 'Please fill in Name, Email, Phone Number, and Password.';
      return;
    }

    const payload: RegisterMemberParam = {
      Name: this.name.trim(),
      Email: this.email.trim(),
      PhoneNumber: this.phoneNumber.trim(),
      Password: this.password,
      Birthday: this.birthday || '',
      ReferralBy: this.referralBy.trim() || '',
      EmailSubcribe: this.emailSubscribe ? 'true' : 'false',
      Image: this.imageName || '',
      ImageByte: this.imageByte || '',
    };

    this.isLoading = true;
    this.authService.registerMember<{ message?: string }>(payload).subscribe({
      next: (res) => {
        this.isLoading = false;
        this.successMessage = res?.message || 'Registration successful! Redirecting to login...';
        this.cdr.detectChanges();
        setTimeout(() => {
          this.router.navigateByUrl('/login', { replaceUrl: true });
        }, 1200);
      },
      error: (err) => {
        this.isLoading = false;
        console.error('RegisterMember error:', err?.error || err);
        const body = err?.error;
        if (typeof body === 'string' && body.trim()) {
          this.errorMessage = body;
        } else if (body?.errors && typeof body.errors === 'object') {
          this.errorMessage = Object.values(body.errors).flat().join(' ');
        } else {
          this.errorMessage =
            body?.message ||
            body?.title ||
            'Registration failed. Please check your details and try again.';
        }
        this.cdr.detectChanges();
      },
    });
  }

  goToLogin(): void {
    this.router.navigateByUrl('/login');
  }
}
