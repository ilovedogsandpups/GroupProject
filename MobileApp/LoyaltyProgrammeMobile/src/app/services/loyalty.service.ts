import { Injectable, inject } from '@angular/core';
import QRCode from 'qrcode';
import { Observable, Subject, catchError, forkJoin, map, of } from 'rxjs';
import { ApiService } from './api.service';

export const DEFAULT_PHONE_NUMBER = '+60108209680';
const API_ORIGIN = 'https://xcodeappapi.xcode.com.my';
const MEMBER_PHONE_KEY = 'member_phone';
const MEMBER_PROFILE_KEY = 'member_profile';

export interface MemberEditParam {
  PhoneNumber: string;
  UserName: string;
  Email: string;
  ImageByte?: string;
  Birthday?: string;
}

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
  Point?: number;
  PointBonus?: number;
  TotalStamp?: number;
  Status?: string;
}

export interface VoucherItem {
  id: string;
  rewardId?: string;
  name: string;
  description: string;
  expiryDate: string;
  pointsRequired?: number;
  discountText?: string;
  code?: string;
  status?: string;
  isExpired: boolean;
  isPending?: boolean;
  isUsed?: boolean;
  claimedAt?: number;
  qrExpiresAt?: number;
  referenceNumber?: string;
  imageUrl?: string | null;
  raw?: Record<string, unknown>;
}

export interface PointTransactionItem {
  id: string;
  title: string;
  description: string;
  date: string;
  timestamp: number;
  points: number; // positive = earned, negative = redeemed
  type: 'earn' | 'redeem';
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  date: string;
  isRead: boolean;
}

/**
 * Provides member profile, points, vouchers, transaction history, and QR generation.
 */
@Injectable({
  providedIn: 'root',
})
export class LoyaltyService {
  private readonly api = inject(ApiService);
  private readonly stateChanged$ = new Subject<void>();
  readonly updates$ = this.stateChanged$.asObservable();

  notifyStateChanged(): void {
    this.stateChanged$.next();
  }

  getMemberPhone(): string {
    return localStorage.getItem(MEMBER_PHONE_KEY) || DEFAULT_PHONE_NUMBER;
  }

  setMemberPhone(phone: string): void {
    if (phone?.trim()) {
      localStorage.setItem(MEMBER_PHONE_KEY, phone.trim());
    }
  }

  getStoredProfile(): MemberDetailsModel | null {
    try {
      const raw = localStorage.getItem(MEMBER_PROFILE_KEY);
      return raw ? (JSON.parse(raw) as MemberDetailsModel) : null;
    } catch {
      return null;
    }
  }

  setStoredProfile(profile: MemberDetailsModel): void {
    localStorage.setItem(MEMBER_PROFILE_KEY, JSON.stringify(profile));
    if (profile.PhoneNumber) {
      this.setMemberPhone(profile.PhoneNumber);
    }
  }

  clearMemberSession(): void {
    localStorage.removeItem(MEMBER_PHONE_KEY);
    localStorage.removeItem(MEMBER_PROFILE_KEY);
  }

  /**
   * Normalizes phone number variants for API lookup (e.g. +60108209680 or 0108209680).
   */
  getApiPhoneQuery(phone?: string): string {
    const raw = (phone || this.getMemberPhone()).trim();
    return raw.startsWith('+60') ? `0${raw.slice(3)}` : raw;
  }

  getTierExp(phone?: string): Observable<number> {
    const queryPhone = this.getApiPhoneQuery(phone);
    return forkJoin({
      txs: this.getPointTransactions(queryPhone),
      member: this.getMemberDetails(queryPhone),
    }).pipe(
      map(({ txs, member }) => {
        const totalEarned = txs
          .filter((t) => t.points > 0)
          .reduce((sum, t) => sum + t.points, 0);
        const spendablePlusDeducted =
          (member?.Point ?? 0) + this.getLocalDeductedPoints(queryPhone);
        return Math.max(totalEarned, spendablePlusDeducted);
      }),
      catchError(() => of(0))
    );
  }

  getMemberDetails(phone?: string): Observable<MemberDetailsModel | null> {
    const queryPhone = this.getApiPhoneQuery(phone);
    return this.api
      .post<unknown>('/api/MemberDetails/GetMemberDetails', { PhoneNumber: queryPhone })
      .pipe(
        map((res) => {
          const item = this.unwrapObject(res) as MemberDetailsModel | null;
          if (item && (item.Name || item.PhoneNumber || item.Email)) {
            const deducted = this.getLocalDeductedPoints(queryPhone);
            if (typeof item.Point === 'number' && deducted > 0) {
              item.Point = Math.max(0, item.Point - deducted);
            }
            this.setStoredProfile(item);
          }
          return item;
        }),
        catchError(() => of(this.getStoredProfile()))
      );
  }

  resolveApiImageUrl(image?: string | null, imageByte?: string | null): string | null {
    const byteStr = (imageByte || '').trim();
    if (byteStr) {
      return byteStr.startsWith('data:') ? byteStr : `data:image/jpeg;base64,${byteStr}`;
    }

    const imgStr = (image || '').trim();
    if (!imgStr) {
      return null;
    }
    if (imgStr.startsWith('http://') || imgStr.startsWith('https://') || imgStr.startsWith('data:')) {
      return imgStr;
    }
    return `${API_ORIGIN}/${imgStr.replace(/^\/+/, '')}`;
  }

  editMemberProfile(payload: MemberEditParam): Observable<unknown> {
    return this.api.post<unknown>('/api/MemberAccount/MemberEditProfile', payload);
  }

  loadMemberByEmail(email: string): Observable<MemberDetailsModel | null> {
    return this.api
      .post<unknown>('/api/ManageMember/FindMemberByEmail', { Email: email.trim() })
      .pipe(
        map((res) => {
          const item = this.unwrapObject(res) as MemberDetailsModel | null;
          if (item && (item.Name || item.PhoneNumber || item.Email)) {
            this.setStoredProfile(item);
          }
          return item;
        }),
        catchError(() => of(null))
      );
  }

  getAllVouchers(): Observable<VoucherItem[]> {
    const queryPhone = this.getApiPhoneQuery();
    return forkJoin({
      catalog: this.api
        .get<unknown>('/api/MemberVoucher/GetAllVoucher')
        .pipe(catchError(() => of([]))),
      available: this.api
        .post<unknown>('/api/MemberVoucher/GetVoucherByPhone', { PhoneNumber: queryPhone })
        .pipe(catchError(() => of([]))),
    }).pipe(
      map(({ catalog, available }) => {
        const merged = new Map<string, VoucherItem>();
        [...this.unwrapList(catalog), ...this.unwrapList(available)].forEach((raw, idx) => {
          const item = this.normalizeVoucher(raw, idx);
          if (!merged.has(item.id)) {
            merged.set(item.id, item);
          }
        });
        return Array.from(merged.values());
      }),
      catchError(() => of([]))
    );
  }

  /**
   * Fetches only vouchers actually claimed/owned by this member account,
   * combining API voucher history with locally claimed/pending/used state.
   */
  getMemberVouchers(phone?: string): Observable<VoucherItem[]> {
    const queryPhone = this.getApiPhoneQuery(phone);
    return forkJoin({
      histories: this.api
        .post<unknown>('/api/MemberAccount/GetMemberVoucherHistories', {
          PhoneNumber: queryPhone,
        })
        .pipe(catchError(() => of([]))),
      redeemed: this.api
        .post<unknown>('/api/History/GetRedeemVoucherRecordByPhoneNumber', {
          PhoneNumber: queryPhone,
        })
        .pipe(catchError(() => of([]))),
    }).pipe(
      map(({ histories, redeemed }) => {
        const apiRecords = [
          ...this.unwrapList(histories),
          ...this.unwrapList(redeemed),
        ];
        const apiRedeemedKeys = new Set(
          apiRecords.map((r) =>
            String(
              r['RewardId'] ?? r['Reward_Id'] ?? r['VoucherId'] ?? r['ReferenceNumber'] ?? r['VoucherName'] ?? r['Name'] ?? ''
            ).toLowerCase()
          )
        );

        const localClaimed = this.getLocalClaimedVouchers(queryPhone).map((v) => {
          const matchedInApi =
            (v.rewardId && apiRedeemedKeys.has(v.rewardId.toLowerCase())) ||
            (v.referenceNumber && apiRedeemedKeys.has(v.referenceNumber.toLowerCase())) ||
            apiRedeemedKeys.has(v.name.toLowerCase()) ||
            apiRedeemedKeys.has(v.id.toLowerCase());

          if (matchedInApi && !v.isUsed) {
            v.isUsed = true;
            v.isPending = false;
            v.status = 'Used';
          } else if (v.isPending && v.qrExpiresAt && v.qrExpiresAt < Date.now() && !v.isUsed) {
            // 5-minute QR expired without POS scan -> still pending/active to retry or stay pending
            v.qrExpiresAt = undefined;
          }
          return v;
        });

        this.saveLocalClaimedVouchers(queryPhone, localClaimed);

        const merged = new Map<string, VoucherItem>();
        localClaimed.forEach((v) => merged.set(v.id, v));

        apiRecords.forEach((raw, idx) => {
          const item = this.normalizeVoucher(raw, idx);
          item.isUsed = true;
          item.isPending = false;
          item.status = 'Used';

          const alreadyMatched = Array.from(merged.values()).some(
            (existing) =>
              existing.id === item.id ||
              (!!existing.rewardId && existing.rewardId === item.rewardId) ||
              (!!existing.referenceNumber &&
                existing.referenceNumber ===
                  String(raw['ReferenceNumber'] ?? raw['VoucherCode'] ?? '')) ||
              (item.name !== 'Loyalty Voucher' &&
                existing.name.toLowerCase() === item.name.toLowerCase())
          );

          if (!alreadyMatched && item.name !== 'Loyalty Voucher') {
            merged.set(item.id, item);
          }
        });

        return Array.from(merged.values());
      }),
      catchError(() => of(this.getLocalClaimedVouchers(queryPhone)))
    );
  }

  private getClaimedStorageKey(phone?: string): string {
    return `claimed_vouchers_${this.getApiPhoneQuery(phone)}`;
  }

  getLocalClaimedVouchers(phone?: string): VoucherItem[] {
    try {
      const raw = localStorage.getItem(this.getClaimedStorageKey(phone));
      return raw ? (JSON.parse(raw) as VoucherItem[]) : [];
    } catch {
      return [];
    }
  }

  private saveLocalClaimedVouchers(phone: string, items: VoucherItem[]): void {
    localStorage.setItem(this.getClaimedStorageKey(phone), JSON.stringify(items));
  }

  getLocalDeductedPoints(phone?: string): number {
    return this.getLocalClaimedVouchers(phone).reduce(
      (sum, v) => sum + (v.pointsRequired ?? 0),
      0
    );
  }

  claimVoucherLocally(voucher: VoucherItem, phone?: string): VoucherItem {
    const queryPhone = this.getApiPhoneQuery(phone);
    const list = this.getLocalClaimedVouchers(queryPhone);
    const existing = list.find(
      (v) =>
        v.id === voucher.id ||
        (!!v.rewardId && v.rewardId === voucher.rewardId)
    );
    if (existing) {
      return existing;
    }

    const refNum = `VCH-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    const claimed: VoucherItem = {
      ...voucher,
      status: 'Active',
      isPending: false,
      isUsed: false,
      claimedAt: Date.now(),
      referenceNumber: voucher.code || refNum,
    };

    list.unshift(claimed);
    this.saveLocalClaimedVouchers(queryPhone, list);
    this.notifyStateChanged();

    return claimed;
  }

  markVoucherPending(voucherId: string, qrExpiresAt: number, phone?: string): VoucherItem | null {
    const queryPhone = this.getApiPhoneQuery(phone);
    const list = this.getLocalClaimedVouchers(queryPhone);
    const target = list.find((v) => v.id === voucherId && !v.isUsed);
    if (!target) {
      return null;
    }
    target.isPending = true;
    target.status = 'Pending';
    target.qrExpiresAt = qrExpiresAt;
    if (!target.referenceNumber) {
      target.referenceNumber = `VCH-${Date.now().toString(36).toUpperCase()}`;
    }
    this.saveLocalClaimedVouchers(queryPhone, list);
    this.notifyStateChanged();
    return target;
  }

  createVoucherQrPayload(voucher: VoucherItem, phone?: string): string {
    const phoneNumber = (phone || this.getMemberPhone()).trim();
    const referenceNumber =
      voucher.referenceNumber ||
      voucher.code ||
      `VCH-${Date.now().toString(36).toUpperCase()}`;
    return JSON.stringify({
      type: 'voucher',
      Reward_Id: voucher.rewardId || voucher.id,
      PhoneNumber: this.getApiPhoneQuery(phoneNumber),
      ReferenceNumber: referenceNumber,
      VoucherName: voucher.name,
      ts: Date.now(),
    });
  }

  getNotifications(phone?: string): Observable<NotificationItem[]> {
    const queryPhone = this.getApiPhoneQuery(phone);
    return this.api
      .post<unknown>('/api/MemberNotification/GetNotificationsFilterMember', {
        PhoneNumber: queryPhone,
      })
      .pipe(
        map((res) =>
          this.unwrapList(res).map((raw, idx) => ({
            id: String(raw['NotificationId'] ?? raw['Notification_Id'] ?? raw['Id'] ?? idx),
            title: String(
              raw['NotificationHeader'] ?? raw['Title'] ?? raw['Header'] ?? 'Notification'
            ),
            body: String(
              raw['NotificationBody'] ?? raw['Body'] ?? raw['Message'] ?? ''
            ),
            date: raw['CreateDate'] ? this.formatDateTime(String(raw['CreateDate'])) : '',
            isRead: Boolean(raw['IsRead'] ?? raw['ReadStatus'] ?? false),
          }))
        ),
        catchError(() => of([]))
      );
  }

  markAllNotificationsRead(phone?: string): Observable<unknown> {
    const queryPhone = this.getApiPhoneQuery(phone);
    return this.api
      .post<unknown>('/api/MemberNotification/UserReadAllNotification', {
        PhoneNumber: queryPhone,
      })
      .pipe(catchError(() => of(null)));
  }

  /**
   * Fetches combined points earn and reward/voucher redemption history, sorted newest first.
   */
  getPointTransactions(phone?: string): Observable<PointTransactionItem[]> {
    const queryPhone = this.getApiPhoneQuery(phone);
    const body = { PhoneNumber: queryPhone };

    return forkJoin({
      all: this.api
        .post<unknown>('/api/History/GetAllRecordByPhoneNumber', body)
        .pipe(catchError(() => of([]))),
      assign: this.api
        .post<unknown>('/api/History/GetAssignPointRecordByPhoneNumber', body)
        .pipe(catchError(() => of([]))),
      redeemReward: this.api
        .post<unknown>('/api/History/GetRedeemRewardRecordByPhoneNumber', body)
        .pipe(catchError(() => of([]))),
      redeemVoucher: this.api
        .post<unknown>('/api/History/GetRedeemVoucherRecordByPhoneNumber', body)
        .pipe(catchError(() => of([]))),
    }).pipe(
      map(({ all, assign, redeemReward, redeemVoucher }) => {
        const items: PointTransactionItem[] = [];

        this.unwrapList(assign).forEach((raw, idx) => {
          items.push(this.normalizeTransaction(raw, `assign-${idx}`, 'earn'));
        });
        this.unwrapList(redeemReward).forEach((raw, idx) => {
          items.push(this.normalizeTransaction(raw, `reward-${idx}`, 'redeem'));
        });
        this.unwrapList(redeemVoucher).forEach((raw, idx) => {
          items.push(this.normalizeTransaction(raw, `voucher-${idx}`, 'redeem'));
        });

        if (items.length === 0) {
          this.unwrapList(all).forEach((raw, idx) => {
            items.push(this.normalizeTransaction(raw, `all-${idx}`));
          });
        }

        // Include locally claimed vouchers (both paid and free 0-pt vouchers) if API didn't record a point deduction
        const hasApiVoucherDeduction = this.unwrapList(redeemVoucher).length > 0;
        if (!hasApiVoucherDeduction) {
          this.getLocalClaimedVouchers(queryPhone).forEach((v) => {
            const cost = v.pointsRequired ?? 0;
            const ts = v.claimedAt ?? Date.now();
            items.push({
              id: `claim-${v.id}`,
              title: `Claimed: ${v.name}`,
              description: v.isUsed ? 'Used' : cost === 0 ? 'Free Voucher' : 'Claimed',
              date: this.formatDateTime(new Date(ts).toISOString()),
              timestamp: ts,
              points: cost > 0 ? -cost : 0,
              type: 'redeem',
            });
          });
        }

        return items.sort((a, b) => b.timestamp - a.timestamp);
      })
    );
  }

  generateUniqueQrPayload(phone?: string): {
    phoneNumber: string;
    token: string;
    payload: string;
  } {
    const phoneNumber = (phone || this.getMemberPhone()).trim();
    const randomPart = Math.random().toString(36).slice(2, 8).toUpperCase();
    const timePart = Date.now().toString(36).toUpperCase();
    const token = `${timePart}-${randomPart}`;
    const payload = JSON.stringify({
      phone: phoneNumber,
      token,
      ts: Date.now(),
    });
    return { phoneNumber, token, payload };
  }

  async generateQrDataUrl(payload: string): Promise<string> {
    return QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      color: {
        dark: '#111827',
        light: '#ffffff',
      },
    });
  }

  private unwrapObject(res: unknown): Record<string, unknown> | null {
    if (!res || typeof res !== 'object') {
      return null;
    }
    const obj = res as Record<string, unknown>;
    const inner = obj['data'] ?? obj['result'] ?? obj['Data'] ?? obj['Result'];
    if (Array.isArray(inner)) {
      return (inner[0] as Record<string, unknown>) ?? null;
    }
    if (inner && typeof inner === 'object') {
      return inner as Record<string, unknown>;
    }
    return obj;
  }

  private unwrapList(res: unknown): Record<string, unknown>[] {
    if (Array.isArray(res)) {
      return res as Record<string, unknown>[];
    }
    if (res && typeof res === 'object') {
      const obj = res as Record<string, unknown>;
      const candidates = [
        obj['data'],
        obj['Data'],
        obj['result'],
        obj['Result'],
        obj['list'],
        obj['List'],
        obj['items'],
      ];
      for (const c of candidates) {
        if (Array.isArray(c)) {
          return c as Record<string, unknown>[];
        }
      }
    }
    return [];
  }

  private normalizeVoucher(raw: Record<string, unknown>, idx: number): VoucherItem {
    const id = String(
      raw['VoucherId'] ?? raw['voucherId'] ?? raw['Id'] ?? raw['id'] ?? idx
    );
    const name = String(
      raw['VoucherName'] ??
        raw['voucherName'] ??
        raw['Title'] ??
        raw['title'] ??
        raw['Name'] ??
        raw['name'] ??
        'Loyalty Voucher'
    );
    const rawDesc = String(
      raw['Description'] ??
        raw['description'] ??
        raw['Terms'] ??
        raw['terms'] ??
        raw['Remark'] ??
        'Present this voucher at the counter to enjoy your reward.'
    );
    const description =
      rawDesc.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() ||
      'Present this voucher at the counter to enjoy your reward.';
    const expiryRaw =
      raw['ExpiryDate'] ??
      raw['expiryDate'] ??
      raw['ExpireDate'] ??
      raw['expireDate'] ??
      raw['ValidUntil'] ??
      raw['EndDate'];
    const expiryDate = expiryRaw ? this.formatDate(String(expiryRaw)) : 'No expiry';
    const pointsVal = Number(
      raw['Point'] ?? raw['point'] ?? raw['PointsRequired'] ?? raw['RedeemPoint'] ?? 0
    );
    const discountVal = raw['Discount'] ?? raw['DiscountAmount'] ?? raw['Value'];
    const imageUrl = this.resolveApiImageUrl(
      (raw['Image'] ?? raw['image'] ?? raw['VoucherImage']) as string | undefined,
      (raw['ImageByte'] ?? raw['imageByte']) as string | undefined
    );
    const statusText = raw['Status'] ? String(raw['Status']) : 'Active';
    const expireTime = expiryRaw ? Date.parse(String(expiryRaw)) : NaN;
    const isExpired =
      statusText.toLowerCase() === 'expired' ||
      (!Number.isNaN(expireTime) && expireTime < Date.now());

    return {
      id,
      rewardId: raw['RewardId']
        ? String(raw['RewardId'])
        : raw['Reward_Id']
          ? String(raw['Reward_Id'])
          : undefined,
      name,
      description,
      expiryDate,
      pointsRequired: Number.isFinite(pointsVal) && pointsVal > 0 ? pointsVal : undefined,
      discountText: discountVal ? String(discountVal) : undefined,
      code: raw['VoucherCode'] ? String(raw['VoucherCode']) : undefined,
      status: statusText,
      isExpired,
      imageUrl,
      raw,
    };
  }

  private normalizeTransaction(
    raw: Record<string, unknown>,
    id: string,
    forcedType?: 'earn' | 'redeem'
  ): PointTransactionItem {
    const rawPoints = Number(
      raw['Point'] ??
        raw['point'] ??
        raw['Points'] ??
        raw['points'] ??
        raw['AssignPoint'] ??
        raw['RedeemPoint'] ??
        raw['PointChange'] ??
        0
    );
    const type: 'earn' | 'redeem' =
      forcedType ?? (rawPoints < 0 ? 'redeem' : 'earn');
    const absPoints = Math.abs(Number.isFinite(rawPoints) ? rawPoints : 0);
    const signedPoints = type === 'redeem' ? -absPoints : absPoints;

    const amount = raw['Amount'] ?? raw['SpendAmount'] ?? raw['TotalAmount'];
    const defaultTitle =
      type === 'redeem'
        ? 'Reward Redeemed'
        : amount
          ? `Purchase RM${Number(amount).toFixed(2)}`
          : 'Points Earned';

    const title = String(
      raw['Title'] ??
        raw['Description'] ??
        raw['description'] ??
        raw['RewardName'] ??
        raw['VoucherName'] ??
        raw['TransactionType'] ??
        raw['Remark'] ??
        defaultTitle
    );

    const dateRaw = String(
      raw['DateTime'] ??
        raw['dateTime'] ??
        raw['CreateDate'] ??
        raw['createDate'] ??
        raw['TransactionDate'] ??
        raw['RedeemDate'] ??
        raw['Date'] ??
        new Date().toISOString()
    );
    const parsedTime = Date.parse(dateRaw);

    return {
      id: String(raw['Id'] ?? raw['TransactionId'] ?? id),
      title,
      description: String(raw['OutletName'] ?? raw['Remark'] ?? raw['Status'] ?? ''),
      date: this.formatDateTime(dateRaw),
      timestamp: Number.isNaN(parsedTime) ? 0 : parsedTime,
      points: signedPoints,
      type,
    };
  }

  private formatDate(value: string): string {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) {
      return value;
    }
    return d.toLocaleDateString('en-MY', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  private formatDateTime(value: string): string {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) {
      return value;
    }
    return d.toLocaleString('en-MY', {
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }
}
