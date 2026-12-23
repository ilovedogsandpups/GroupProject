import { Injectable } from '@angular/core';

export interface MemberDetailsModel {
  UserId?: string;
  Name?: string;
  Email?: string;
  PhoneNumber?: string;
  BirthDate?: string;
  ReferralCode?: string;
  ReferralBy?: string;
  Tier?: string;
  Image?: string;
  ImageByte?: string;
  Balance?: number;
  TotalTopupAmount?: number;
  Point?: number;
  PointBonus?: number;
  TotalStamp?: number;
  Status?: string;
  EmailVerified?: boolean;
  PhoneVerified?: boolean;
}

/**
 * In-memory session store replacing browser localStorage.
 * All member data is fetched fresh from the API and held only for the active session.
 */
@Injectable({
  providedIn: 'root',
})
export class SessionService {
  private token: string | null = null;
  private memberPhone: string | null = null;
  private memberProfile: MemberDetailsModel | null = null;
  private biometricEnabled = true;

  getToken(): string | null {
    return this.token;
  }

  setToken(token: string | null): void {
    this.token = token?.trim() || null;
  }

  clearToken(): void {
    this.token = null;
  }

  getMemberPhone(): string {
    return this.memberPhone || '';
  }

  setMemberPhone(phone: string | null): void {
    const trimmed = phone?.trim() || '';
    this.memberPhone = trimmed || null;
  }

  getMemberProfile(): MemberDetailsModel | null {
    return this.memberProfile;
  }

  setMemberProfile(profile: MemberDetailsModel | null): void {
    this.memberProfile = profile;
    if (profile?.PhoneNumber?.trim()) {
      this.memberPhone = profile.PhoneNumber.trim();
    }
  }

  hasMemberSession(): boolean {
    return !!this.memberPhone;
  }

  isBiometricEnabled(): boolean {
    return this.biometricEnabled;
  }

  setBiometricEnabled(enabled: boolean): void {
    this.biometricEnabled = enabled;
  }

  clearMemberSession(): void {
    this.memberPhone = null;
    this.memberProfile = null;
  }

  clearAll(): void {
    this.clearToken();
    this.clearMemberSession();
  }
}
