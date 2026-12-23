import { Injectable, inject } from '@angular/core';
import QRCode from 'qrcode';
import { Observable, Subject, catchError, forkJoin, map, of } from 'rxjs';
import { ApiService } from './api.service';
import { MemberDetailsModel, SessionService } from './session.service';

export type { MemberDetailsModel } from './session.service';

const API_ORIGIN = 'https://xcodeappapi.xcode.com.my';

export type CatalogItemKind = 'voucher' | 'reward';

export interface MemberEditParam {
  PhoneNumber: string;
  UserName: string;
  Email: string;
  ImageByte?: string;
  Birthday?: string;
}

export interface CatalogItem {
  kind: CatalogItemKind;
  id: string;
  rewardId?: string;
  name: string;
  shortTitle?: string;
  subTitle?: string;
  description: string;
  tnc?: string;
  category?: string;
  apiType?: string;
  expiryDate: string;
  createDate?: string;
  pointsRequired?: number;
  discountText?: string;
  code?: string;
  status: string;
  isExpired: boolean;
  isUsed: boolean;
  referenceNumber?: string;
  imageUrl?: string | null;
  raw?: Record<string, unknown>;
}

export interface VoucherItem extends CatalogItem {
  kind: 'voucher';
}

export interface RewardItem extends CatalogItem {
  kind: 'reward';
}

export type TransactionKind = 'earn' | 'voucher' | 'reward';

export interface PointTransactionItem {
  id: string;
  title: string;
  description: string;
  date: string;
  timestamp: number;
  points: number; // positive = earned, negative = redeemed
  type: 'earn' | 'redeem';
  kind: TransactionKind;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  date: string;
  isRead: boolean;
}

/**
 * Syncs member profile, points, vouchers, rewards, transaction history, notifications,
 * and QR generation directly with the Loyalty App V2 API without using localStorage.
 */
@Injectable({
  providedIn: 'root',
})
export class LoyaltyService {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);
  private readonly stateChanged$ = new Subject<void>();
  readonly updates$ = this.stateChanged$.asObservable();

  notifyStateChanged(): void {
    this.stateChanged$.next();
  }

  getMemberPhone(): string {
    return this.session.getMemberPhone();
  }

  setMemberPhone(phone: string): void {
    this.session.setMemberPhone(phone);
  }

  getStoredProfile(): MemberDetailsModel | null {
    return this.session.getMemberProfile();
  }

  setStoredProfile(profile: MemberDetailsModel): void {
    this.session.setMemberProfile(profile);
  }

  clearMemberSession(): void {
    this.session.clearMemberSession();
  }

  /**
   * Normalizes phone number variants for API lookup (e.g. +60108209680 -> 0108209680).
   */
  getApiPhoneQuery(phone?: string): string {
    const raw = (phone || this.getMemberPhone()).trim();
    return raw.startsWith('+60') ? `0${raw.slice(3)}` : raw;
  }

  /**
   * Returns deduplicated phone variants (raw, 0..., +60...) because backend records
   * may store either format depending on how the member registered or was scanned.
   */
  private getPhoneVariants(phone?: string): string[] {
    const raw = (phone || this.getMemberPhone()).trim();
    if (!raw) {
      return [];
    }
    const variants = new Set<string>([raw]);
    if (raw.startsWith('+60')) {
      variants.add(`0${raw.slice(3)}`);
    } else if (raw.startsWith('0') && raw.length >= 9) {
      variants.add(`+60${raw.slice(1)}`);
    }
    return Array.from(variants);
  }

  private postForAllPhoneVariants(
    endpoint: string,
    phone?: string,
    key: 'PhoneNumber' | 'Phone' = 'PhoneNumber'
  ): Observable<Record<string, unknown>[]> {
    const variants = this.getPhoneVariants(phone);
    if (variants.length === 0) {
      return of([]);
    }
    return forkJoin(
      variants.map((variant) =>
        this.api
          .post<unknown>(endpoint, { [key]: variant })
          .pipe(
            map((res) => this.unwrapList(res)),
            catchError(() => of([]))
          )
      )
    ).pipe(map((lists) => lists.flat()));
  }

  /**
   * Fetches fresh member profile and point balance from POST /api/MemberDetails/GetMemberDetails.
   */
  getMemberDetails(phone?: string): Observable<MemberDetailsModel | null> {
    const queryPhone = this.getApiPhoneQuery(phone);
    if (!queryPhone) {
      return of(null);
    }
    return this.api
      .post<unknown>('/api/MemberDetails/GetMemberDetails', { PhoneNumber: queryPhone })
      .pipe(
        map((res) => {
          const item = this.unwrapObject(res) as MemberDetailsModel | null;
          if (item && (item.Name || item.PhoneNumber || item.Email)) {
            this.setStoredProfile(item);
            return item;
          }
          return null;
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
    const trimmed = email.trim();
    if (!trimmed) {
      return of(null);
    }
    return this.api
      .post<unknown>('/api/ManageMember/FindMemberByEmail', { Email: trimmed })
      .pipe(
        map((res) => {
          const item = this.unwrapObject(res) as MemberDetailsModel | null;
          if (item && (item.Name || item.PhoneNumber || item.Email)) {
            this.setStoredProfile(item);
            return item;
          }
          return null;
        }),
        catchError(() => of(null))
      );
  }

  // ---------- Vouchers (MemberVoucher + MemberAccount voucher endpoints) ----------

  /**
   * Fetches all vouchers from GET /api/MemberVoucher/GetAllVoucher
   * merged with member-eligible vouchers from POST /api/MemberVoucher/GetVoucherByPhone.
   * Excludes any record explicitly typed as a Reward.
   */
  getAllVouchers(phone?: string): Observable<VoucherItem[]> {
    const queryPhone = this.getApiPhoneQuery(phone);
    const available$ = queryPhone
      ? this.api
          .post<unknown>('/api/MemberVoucher/GetVoucherByPhone', { PhoneNumber: queryPhone })
          .pipe(catchError(() => of([])))
      : of([]);

    return forkJoin({
      catalog: this.api
        .get<unknown>('/api/MemberVoucher/GetAllVoucher')
        .pipe(catchError(() => of([]))),
      available: available$,
    }).pipe(
      map(({ catalog, available }) => {
        const merged = new Map<string, VoucherItem>();
        [...this.unwrapList(catalog), ...this.unwrapList(available)]
          .filter((raw) => !this.isExplicitlyReward(raw))
          .forEach((raw, idx) => {
            const item = this.normalizeCatalogItem(raw, idx, 'voucher') as VoucherItem;
            const key = this.getCatalogKey(item);
            if (!merged.has(key)) {
              merged.set(key, item);
            }
          });
        return Array.from(merged.values());
      }),
      catchError(() => of([]))
    );
  }

  /**
   * Fetches voucher details via POST /api/MemberVoucher/GetVoucherById.
   */
  getVoucherById(rewardId: string, phone?: string): Observable<VoucherItem | null> {
    const queryPhone = this.getApiPhoneQuery(phone);
    return this.api
      .post<unknown>('/api/MemberVoucher/GetVoucherById', {
        RewardId: rewardId,
        PhoneNumber: queryPhone,
      })
      .pipe(
        map((res) => {
          const obj = this.unwrapObject(res);
          return obj ? (this.normalizeCatalogItem(obj, 0, 'voucher') as VoucherItem) : null;
        }),
        catchError(() => of(null))
      );
  }

  /**
   * Fetches member voucher history & redemptions directly from the API:
   * - POST /api/MemberAccount/GetMemberVoucherHistories
   * - POST /api/History/GetRedeemVoucherRecordByPhoneNumber
   * - POST /api/MerchantTransactionHistories/GetAllVoucherRecordsFilterByMember
   */
  getMemberVouchers(phone?: string): Observable<VoucherItem[]> {
    const variants = this.getPhoneVariants(phone);
    if (variants.length === 0) {
      return of([]);
    }
    return forkJoin({
      histories: this.postForAllPhoneVariants(
        '/api/MemberAccount/GetMemberVoucherHistories',
        phone
      ),
      redeemed: this.postForAllPhoneVariants(
        '/api/History/GetRedeemVoucherRecordByPhoneNumber',
        phone
      ),
      merchantRecords: this.postForAllPhoneVariants(
        '/api/MerchantTransactionHistories/GetAllVoucherRecordsFilterByMember',
        phone,
        'Phone'
      ),
    }).pipe(
      map(({ histories, redeemed, merchantRecords }) => {
        const merged = new Map<string, VoucherItem>();
        const allRaw = [...histories, ...redeemed, ...merchantRecords];

        allRaw
          .filter((raw) => !this.isExplicitlyReward(raw))
          .forEach((raw, idx) => {
            const rawStatus = raw['Status'] ? String(raw['Status']).trim().toLowerCase() : '';
            const isExplicitlyActive = rawStatus === 'active' || rawStatus === 'available';
            const item = this.normalizeCatalogItem(
              raw,
              idx,
              'voucher',
              !isExplicitlyActive
            ) as VoucherItem;
            const key = this.getHistoryKey(item, raw, idx, 'v-hist');
            if (!merged.has(key)) {
              merged.set(key, item);
            }
          });

        return Array.from(merged.values());
      }),
      catchError(() => of([]))
    );
  }

  // ---------- Rewards (MemberReward + MemberAccount reward endpoints) ----------

  /**
   * Fetches all rewards from GET /api/MemberReward/GetRewards.
   * Excludes any record explicitly typed as a Voucher.
   */
  getAllRewards(): Observable<RewardItem[]> {
    return this.api.get<unknown>('/api/MemberReward/GetRewards').pipe(
      map((res) => {
        const merged = new Map<string, RewardItem>();
        this.unwrapList(res)
          .filter((raw) => !this.isExplicitlyVoucher(raw))
          .forEach((raw, idx) => {
            const item = this.normalizeCatalogItem(raw, idx, 'reward') as RewardItem;
            const key = this.getCatalogKey(item);
            if (!merged.has(key)) {
              merged.set(key, item);
            }
          });
        return Array.from(merged.values());
      }),
      catchError(() => of([]))
    );
  }

  /**
   * Fetches reward details via POST /api/MemberReward/FindReward.
   */
  getRewardById(rewardId: string): Observable<RewardItem | null> {
    return this.api
      .post<unknown>('/api/MemberReward/FindReward', { RewardId: rewardId })
      .pipe(
        map((res) => {
          const obj = this.unwrapObject(res);
          return obj ? (this.normalizeCatalogItem(obj, 0, 'reward') as RewardItem) : null;
        }),
        catchError(() => of(null))
      );
  }

  /**
   * Fetches member reward holdings & redemptions directly from the API:
   * - POST /api/MemberAccount/GetMemberReward
   * - POST /api/History/GetRedeemRewardRecordByPhoneNumber
   * - POST /api/MerchantTransactionHistories/GetAllRewardsRecordsFilterByMember
   */
  getMemberRewards(phone?: string): Observable<RewardItem[]> {
    const variants = this.getPhoneVariants(phone);
    if (variants.length === 0) {
      return of([]);
    }
    return forkJoin({
      memberRewards: this.postForAllPhoneVariants(
        '/api/MemberAccount/GetMemberReward',
        phone
      ),
      redeemed: this.postForAllPhoneVariants(
        '/api/History/GetRedeemRewardRecordByPhoneNumber',
        phone
      ),
      merchantRecords: this.postForAllPhoneVariants(
        '/api/MerchantTransactionHistories/GetAllRewardsRecordsFilterByMember',
        phone,
        'Phone'
      ),
    }).pipe(
      map(({ memberRewards, redeemed, merchantRecords }) => {
        const merged = new Map<string, RewardItem>();
        const allRaw = [...memberRewards, ...redeemed, ...merchantRecords];

        allRaw
          .filter((raw) => !this.isExplicitlyVoucher(raw))
          .forEach((raw, idx) => {
            const rawStatus = raw['Status'] ? String(raw['Status']).trim().toLowerCase() : '';
            const isExplicitlyActive = rawStatus === 'active' || rawStatus === 'available';
            const item = this.normalizeCatalogItem(
              raw,
              idx,
              'reward',
              !isExplicitlyActive
            ) as RewardItem;
            const key = this.getHistoryKey(item, raw, idx, 'r-hist');
            if (!merged.has(key)) {
              merged.set(key, item);
            }
          });

        return Array.from(merged.values());
      }),
      catchError(() => of([]))
    );
  }

  /**
   * Builds a differentiated QR payload for POS scanning (MerchantScanReward/ScanReward).
   */
  createRedemptionQrPayload(
    item: CatalogItem,
    phone?: string
  ): { payload: string; referenceNumber: string } {
    const queryPhone = this.getApiPhoneQuery(phone);
    const prefix = item.kind === 'voucher' ? 'VCH' : 'RWD';
    const referenceNumber =
      item.referenceNumber ||
      item.code ||
      `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;

    const payload = JSON.stringify({
      type: item.kind,
      Reward_Id: item.rewardId || item.id,
      PhoneNumber: queryPhone,
      phone: queryPhone,
      ReferenceNumber: referenceNumber,
      Name: item.name,
      ts: Date.now(),
    });

    return { payload, referenceNumber };
  }

  // ---------- Notifications ----------

  getNotifications(phone?: string): Observable<NotificationItem[]> {
    const queryPhone = this.getApiPhoneQuery(phone);
    if (!queryPhone) {
      return of([]);
    }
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
    if (!queryPhone) {
      return of(null);
    }
    return this.api
      .post<unknown>('/api/MemberNotification/UserReadAllNotification', {
        PhoneNumber: queryPhone,
      })
      .pipe(catchError(() => of(null)));
  }

  // ---------- Transaction History ----------

  /**
   * Fetches points earn, voucher redemption, and reward redemption history directly from the API,
   * differentiated by kind ('earn' | 'voucher' | 'reward') and sorted newest first.
   */
  getPointTransactions(phone?: string): Observable<PointTransactionItem[]> {
    const variants = this.getPhoneVariants(phone);
    if (variants.length === 0) {
      return of([]);
    }

    return forkJoin({
      assign: this.postForAllPhoneVariants(
        '/api/History/GetAssignPointRecordByPhoneNumber',
        phone
      ),
      redeemRewardHistory: this.postForAllPhoneVariants(
        '/api/History/GetRedeemRewardRecordByPhoneNumber',
        phone
      ),
      redeemVoucherHistory: this.postForAllPhoneVariants(
        '/api/History/GetRedeemVoucherRecordByPhoneNumber',
        phone
      ),
      memberVouchers: this.postForAllPhoneVariants(
        '/api/MemberAccount/GetMemberVoucherHistories',
        phone
      ),
      memberRewards: this.postForAllPhoneVariants(
        '/api/MemberAccount/GetMemberReward',
        phone
      ),
    }).pipe(
      map(
        ({
          assign,
          redeemRewardHistory,
          redeemVoucherHistory,
          memberVouchers,
          memberRewards,
        }) => {
          const items: PointTransactionItem[] = [];
          const seen = new Set<string>();

          const pushUnique = (item: PointTransactionItem): void => {
            const dedupeKey = `${item.kind}-${item.id}`;
            if (!seen.has(dedupeKey)) {
              seen.add(dedupeKey);
              items.push(item);
            }
          };

          assign.forEach((raw, idx) => {
            pushUnique(this.normalizeTransaction(raw, `assign-${idx}`, 'earn'));
          });

          [...memberRewards, ...redeemRewardHistory]
            .filter((raw) => !this.isExplicitlyVoucher(raw))
            .forEach((raw, idx) => {
              pushUnique(this.normalizeTransaction(raw, `reward-${idx}`, 'reward'));
            });

          [...memberVouchers, ...redeemVoucherHistory]
            .filter((raw) => !this.isExplicitlyReward(raw))
            .forEach((raw, idx) => {
              pushUnique(this.normalizeTransaction(raw, `voucher-${idx}`, 'voucher'));
            });

          return items.sort((a, b) => b.timestamp - a.timestamp);
        }
      )
    );
  }

  // ---------- Member QR Code ----------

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
    if (!payload || !payload.trim()) {
      return '';
    }
    return QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      color: {
        dark: '#111827',
        light: '#ffffff',
      },
    });
  }

  // ---------- Helpers ----------

  private isExplicitlyVoucher(raw: Record<string, unknown>): boolean {
    const typeStr = String(raw['Type'] ?? raw['type'] ?? '').trim().toLowerCase();
    return typeStr === 'voucher';
  }

  private isExplicitlyReward(raw: Record<string, unknown>): boolean {
    const typeStr = String(raw['Type'] ?? raw['type'] ?? '').trim().toLowerCase();
    return typeStr === 'reward';
  }

  private getCatalogKey(item: CatalogItem): string {
    return (item.rewardId || item.id).toLowerCase();
  }

  private getHistoryKey(
    item: CatalogItem,
    raw: Record<string, unknown>,
    idx: number,
    prefix: string
  ): string {
    const uniqueRef =
      raw['Id'] ??
      item.referenceNumber ??
      raw['RedeemDate'] ??
      item.rewardId ??
      `${prefix}-${idx}`;
    return `${item.kind}-${String(uniqueRef).toLowerCase()}`;
  }

  private stripHtml(value: string): string {
    return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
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

  private normalizeCatalogItem(
    raw: Record<string, unknown>,
    idx: number,
    kind: CatalogItemKind,
    defaultUsed = false
  ): CatalogItem {
    const isVoucher = kind === 'voucher';
    const rewardIdRaw = raw['RewardId'] ?? raw['Reward_Id'] ?? raw['rewardId'];
    const id = String(
      raw['VoucherId'] ??
        raw['voucherId'] ??
        rewardIdRaw ??
        raw['Id'] ??
        raw['id'] ??
        idx
    );
    const defaultName = isVoucher ? 'Loyalty Voucher' : 'Loyalty Reward';
    const name = String(
      raw['VoucherName'] ??
        raw['voucherName'] ??
        raw['RewardName'] ??
        raw['rewardName'] ??
        raw['Title'] ??
        raw['title'] ??
        raw['Name'] ??
        raw['name'] ??
        (defaultUsed ? raw['Description'] : undefined) ??
        defaultName
    );
    const shortTitle = raw['ShortTitle'] ? String(raw['ShortTitle']).trim() : undefined;
    const subTitle = raw['SubTitle'] ? String(raw['SubTitle']).trim() : undefined;
    const defaultDesc = defaultUsed
      ? raw['Merchant_Id']
        ? `${isVoucher ? 'Used' : 'Redeemed'} at merchant ${String(raw['Merchant_Id'])}`
        : isVoucher
          ? 'This voucher has been used.'
          : 'This reward has been redeemed.'
      : isVoucher
        ? 'Present this voucher QR code at the counter to enjoy your discount.'
        : 'Present this reward QR code at the counter to redeem your reward.';
    const rawDesc = String(
      (defaultUsed
        ? raw['Msg'] ?? raw['Remark']
        : raw['Description'] ?? raw['description'] ?? raw['Msg'] ?? raw['Remark']) ??
        defaultDesc
    );
    const description = this.stripHtml(rawDesc) || defaultDesc;
    const tncRaw = raw['TnC'] ?? raw['Terms'] ?? raw['terms'];
    const tnc = tncRaw ? this.stripHtml(String(tncRaw)) : undefined;
    const category = raw['Category'] ? String(raw['Category']).trim() : undefined;
    const apiType = raw['Type'] ? String(raw['Type']).trim() : isVoucher ? 'Voucher' : 'Reward';

    const createRaw = raw['CreateDate'] ?? raw['createDate'] ?? raw['RedeemDate'];
    const createDate = createRaw ? this.formatDate(String(createRaw)) : undefined;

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
    const discountVal = raw['DiscountAmount'] ?? raw['Discount'] ?? raw['Value'];
    const imageUrl = this.resolveApiImageUrl(
      (raw['Image'] ?? raw['image'] ?? raw['VoucherImage'] ?? raw['RewardImage']) as
        | string
        | undefined,
      (raw['ImageByte'] ?? raw['imageByte']) as string | undefined
    );
    const statusText = raw['Status']
      ? String(raw['Status'])
      : defaultUsed
        ? isVoucher
          ? 'Used'
          : 'Redeemed'
        : 'Active';
    const expireTime = expiryRaw ? Date.parse(String(expiryRaw)) : NaN;
    const isExpired =
      !defaultUsed &&
      (statusText.toLowerCase() === 'expired' ||
        (!Number.isNaN(expireTime) && expireTime < Date.now()));

    const code = raw['VoucherCode']
      ? String(raw['VoucherCode'])
      : raw['ReferenceNumber']
        ? String(raw['ReferenceNumber'])
        : undefined;

    return {
      kind,
      id,
      rewardId: rewardIdRaw ? String(rewardIdRaw) : undefined,
      name,
      shortTitle,
      subTitle,
      description,
      tnc,
      category,
      apiType,
      expiryDate,
      createDate,
      pointsRequired: Number.isFinite(pointsVal) && pointsVal > 0 ? pointsVal : undefined,
      discountText: discountVal ? String(discountVal).trim() : undefined,
      code,
      referenceNumber: raw['ReferenceNumber'] ? String(raw['ReferenceNumber']) : code,
      status: statusText,
      isExpired,
      isUsed: defaultUsed,
      imageUrl,
      raw,
    };
  }

  private normalizeTransaction(
    raw: Record<string, unknown>,
    id: string,
    forcedKind?: TransactionKind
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

    let kind: TransactionKind;
    if (forcedKind) {
      kind = forcedKind;
    } else if (this.isExplicitlyVoucher(raw) || raw['VoucherId'] || raw['VoucherName']) {
      kind = 'voucher';
    } else if (
      this.isExplicitlyReward(raw) ||
      raw['Reward_Id'] ||
      raw['RewardId'] ||
      raw['RewardName'] ||
      rawPoints < 0
    ) {
      kind = 'reward';
    } else {
      kind = 'earn';
    }

    const type: 'earn' | 'redeem' = kind === 'earn' ? 'earn' : 'redeem';
    const absPoints = Math.abs(Number.isFinite(rawPoints) ? rawPoints : 0);
    const signedPoints = type === 'redeem' ? -absPoints : absPoints;

    const amount = raw['Amount'] ?? raw['SpendAmount'] ?? raw['TotalAmount'];
    const defaultTitle =
      kind === 'voucher'
        ? 'Voucher Redeemed'
        : kind === 'reward'
          ? 'Reward Redeemed'
          : amount
            ? `Purchase RM${Number(amount).toFixed(2)}`
            : 'Points Earned';

    const title = String(
      raw['Title'] ??
        raw['Description'] ??
        raw['description'] ??
        raw['VoucherName'] ??
        raw['RewardName'] ??
        raw['TransactionType'] ??
        raw['Msg'] ??
        raw['Remark'] ??
        defaultTitle
    );

    const dateRaw = String(
      raw['DateTime'] ??
        raw['dateTime'] ??
        raw['DateAssign'] ??
        raw['CreateDate'] ??
        raw['createDate'] ??
        raw['TransactionDate'] ??
        raw['RedeemDate'] ??
        raw['Date'] ??
        new Date().toISOString()
    );
    const parsedTime = Date.parse(dateRaw);

    return {
      id: String(raw['Id'] ?? raw['PointRecordId'] ?? raw['TransactionId'] ?? id),
      title,
      description: String(
        raw['OutletName'] ?? raw['Merchant_Id'] ?? raw['Remark'] ?? raw['Status'] ?? ''
      ),
      date: this.formatDateTime(dateRaw),
      timestamp: Number.isNaN(parsedTime) ? 0 : parsedTime,
      points: signedPoints,
      type,
      kind,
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
