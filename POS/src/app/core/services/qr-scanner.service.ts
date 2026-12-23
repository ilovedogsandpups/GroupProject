import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { BarcodeFormat, BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import { VoucherQrPayload } from '../models/pos.models';

@Injectable({
  providedIn: 'root',
})
export class QrScannerService {
  isNativeSupported(): boolean {
    return Capacitor.isNativePlatform();
  }

  private async scanRawQrCode(unsupportedMessage: string): Promise<string> {
    if (!this.isNativeSupported()) {
      throw new Error(unsupportedMessage);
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

    return value;
  }

  async scanQrCode(): Promise<string> {
    const value = await this.scanRawQrCode(
      'Native QR scanner is only available on iOS/Android. Please type the phone number below.'
    );

    let parsed: { phone?: string };
    try {
      parsed = JSON.parse(value) as { phone?: string };
    } catch {
      throw new Error('Invalid customer QR code.');
    }

    if (!parsed.phone?.trim()) {
      throw new Error('QR code does not contain a phone number.');
    }

    return parsed.phone.trim();
  }

  parseVoucherQr(raw: string): VoucherQrPayload {
    let parsed: Partial<VoucherQrPayload>;
    try {
      parsed = JSON.parse(raw) as Partial<VoucherQrPayload>;
    } catch {
      throw new Error('Invalid voucher or reward QR code.');
    }

    const rewardId = parsed.Reward_Id?.trim();
    const phoneNumber = (parsed.PhoneNumber || parsed.phone)?.trim();
    const referenceNumber = parsed.ReferenceNumber?.trim();

    if (
      (parsed.type !== 'voucher' && parsed.type !== 'reward') ||
      !rewardId ||
      !phoneNumber ||
      !referenceNumber
    ) {
      throw new Error('QR code is not a valid voucher or reward.');
    }

    return {
      type: parsed.type,
      Reward_Id: rewardId,
      PhoneNumber: phoneNumber,
      ReferenceNumber: referenceNumber,
      VoucherName: parsed.VoucherName?.trim(),
      Name: parsed.Name?.trim(),
      ts: parsed.ts,
    };
  }

  async scanVoucherQr(): Promise<VoucherQrPayload> {
    const value = await this.scanRawQrCode(
      'Native QR scanner is only available on iOS/Android.'
    );
    return this.parseVoucherQr(value);
  }
}
