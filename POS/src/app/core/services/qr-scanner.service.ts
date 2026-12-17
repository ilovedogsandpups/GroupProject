import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { BarcodeFormat, BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';

@Injectable({
  providedIn: 'root',
})
export class QrScannerService {
  isNativeSupported(): boolean {
    return Capacitor.isNativePlatform();
  }

  async scanQrCode(): Promise<string> {
    if (!this.isNativeSupported()) {
      throw new Error(
        'Native QR scanner is only available on iOS/Android. Please type the phone number below.'
      );
    }

    const { camera } = await BarcodeScanner.requestPermissions();
    if (camera !== 'granted' && camera !== 'limited') {
      throw new Error('Camera permission is required to scan QR codes.');
    }

    const { barcodes } = await BarcodeScanner.scan({
      formats: [BarcodeFormat.QrCode],
    });

    const value = barcodes?.[0]?.rawValue?.trim();
    if (!value) {
      throw new Error('No QR code detected. Please try again.');
    }

    const { phone } = JSON.parse(value) as { phone?: string };
    if (!phone?.trim()) {
      throw new Error('QR code does not contain a phone number.');
    }

    return phone.trim();
  }
}
