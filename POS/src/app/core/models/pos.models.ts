export interface MerchantLoginParam {
  MerchantId: string;
  Password: string;
}

export interface MerchantProfile {
  Id?: number;
  MerchantId: string;
  MerchantName?: string;
  Phone1?: string;
  Address?: string;
  Status?: string;
  StaffName?: string;
}

export interface ScanDetailsParam {
  Phone: string;
}

export interface PostPhoneNumberParam {
  PhoneNumber: string;
}

export interface Member {
  Id?: number;
  UserId?: string;
  Name?: string;
  Email?: string;
  PhoneNumber?: string;
  BirthDate?: string;
  AccountStatus?: string;
  Tier?: string;
}

export interface MemberDetails extends Member {
  WalletId?: string;
  Balance?: number;
  Point?: number | null;
  Status?: string;
  TotalStamp?: number;
}

export interface WalletDetails {
  Id?: number;
  WalletId?: string;
  UserId?: string;
  PhoneNumber?: string;
  Balance?: number;
  TotalTopupAmount?: number;
  Point?: number | null;
  CreateDate?: string;
  ExpireDate?: string | null;
  Status?: string;
  PointBonus?: number;
  Tier?: string;
  TotalStamp?: number;
}

export interface SpendParam {
  ReferenceNumber: string;
  Amount: number;
  PhoneNumber: string;
  PaymentMethod: string;
  ReceiptXaml: string;
  UseStampDiscount: boolean;
  DiscountAmount: number;
  GrandAmount: number;
  MerchantId: string;
  StampUseCount: number;
  StaffName: string;
  StaffPassword: string;
}

export interface AssignRecordParam {
  PhoneNumber: string;
  Point: number;
  MerchantId: string;
  Description: string;
  StaffName: string;
  StaffPassword: string;
}

export interface ScanRedeemParam {
  Reward_Id: string;
  Merchant_Id: string;
  PhoneNumber: string;
  ReferenceNumber: string;
  StaffName: string;
  StaffPassword: string;
}

export interface VoucherQrPayload {
  type: 'voucher' | 'reward';
  Reward_Id: string;
  PhoneNumber: string;
  ReferenceNumber: string;
  VoucherName?: string;
  Name?: string;
  phone?: string;
  ts?: number;
}

export interface VoucherItem {
  Id?: number;
  RewardId?: string;
  Name?: string;
  Title?: string;
  SubTitle?: string;
  Description?: string;
  DiscountAmount?: string;
  Point?: number | null;
  CreateDate?: string | null;
  ExpireDate?: string | null;
  Status?: string;
  Category?: string;
}

export interface SpendRecord {
  Id?: number;
  SpendId?: string;
  ReferenceNumber?: string;
  PhoneNumber?: string;
  Amount?: number;
  GrandAmount?: number;
  RewardPoint?: number;
  SpendTime?: string;
  PaymentMethod?: string;
  Status?: string;
  MerchantId?: string;
  StaffName?: string;
}

export interface PointRecord {
  Id?: number;
  PointRecordId?: string;
  Point?: number;
  MemberName?: string;
  MemberPhone?: string;
  DateAssign?: string;
  MerchantId?: string;
  Description?: string;
  StaffName?: string;
}

export interface PosTransactionItem {
  id: string;
  type: 'sale' | 'point';
  title: string;
  subtitle: string;
  date: Date;
  points: number;
  amount?: number;
}
