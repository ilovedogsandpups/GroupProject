import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AssignRecordParam,
  Member,
  MemberDetails,
  MerchantLoginParam,
  PointRecord,
  PostPhoneNumberParam,
  ScanDetailsParam,
  ScanRedeemParam,
  SpendParam,
  SpendRecord,
  VoucherItem,
  WalletDetails,
} from '../models/pos.models';

@Injectable({
  providedIn: 'root',
})
export class PosApiService {
  private readonly baseUrl = environment.apiBaseUrl;

  constructor(private readonly http: HttpClient) {}

  merchantLogin(payload: MerchantLoginParam): Observable<unknown> {
    return this.http.post(
      `${this.baseUrl}/api/MerchantLogin/MerchantPosMachineLoginGetProfile`,
      payload
    );
  }

  scanGetMemberDetails(phone: string): Observable<unknown> {
    const body: ScanDetailsParam = { Phone: phone };
    return this.http.post(
      `${this.baseUrl}/api/MerchantScanMemberInfo/ScanGetMemberDetails`,
      body
    );
  }

  findMemberByPhone(phoneNumber: string): Observable<Member | null> {
    const body: PostPhoneNumberParam = { PhoneNumber: phoneNumber };
    return this.http.post<Member | null>(
      `${this.baseUrl}/api/ManageMember/FindMemberByPhone`,
      body
    );
  }

  getMemberDetails(phoneNumber: string): Observable<MemberDetails | null> {
    const body: PostPhoneNumberParam = { PhoneNumber: phoneNumber };
    return this.http.post<MemberDetails | null>(
      `${this.baseUrl}/api/MemberDetails/GetMemberDetails`,
      body
    );
  }

  getWalletDetails(phoneNumber: string): Observable<WalletDetails | WalletDetails[] | null> {
    const body: PostPhoneNumberParam = { PhoneNumber: phoneNumber };
    return this.http.post<WalletDetails | WalletDetails[] | null>(
      `${this.baseUrl}/api/MemberWallet/MemberGetWalletDetails`,
      body
    );
  }

  cashSpend(payload: SpendParam): Observable<string> {
    return this.http.post(`${this.baseUrl}/api/MerchantSpend/CashSpend`, payload, {
      responseType: 'text',
    });
  }

  assignPoint(payload: AssignRecordParam): Observable<string> {
    return this.http.post(`${this.baseUrl}/api/ManagePoint/AssignPoint`, payload, {
      responseType: 'text',
    });
  }

  getVouchersByPhone(phoneNumber: string): Observable<VoucherItem[]> {
    const body: PostPhoneNumberParam = { PhoneNumber: phoneNumber };
    return this.http.post<VoucherItem[]>(
      `${this.baseUrl}/api/MemberVoucher/GetVoucherByPhone`,
      body
    );
  }

  scanReward(payload: ScanRedeemParam): Observable<string> {
    return this.http.post(
      `${this.baseUrl}/api/MerchantScanReward/ScanReward`,
      payload,
      { responseType: 'text' }
    );
  }

  getMemberSpendRecords(phoneNumber: string): Observable<SpendRecord[]> {
    const body: PostPhoneNumberParam = { PhoneNumber: phoneNumber };
    return this.http.post<SpendRecord[]>(
      `${this.baseUrl}/api/MerchantTransactionHistories/GetMemberSpendRecords`,
      body
    );
  }

  getAssignPointRecords(phoneNumber: string): Observable<PointRecord[]> {
    const body: PostPhoneNumberParam = { PhoneNumber: phoneNumber };
    return this.http.post<PointRecord[]>(
      `${this.baseUrl}/api/History/GetAssignPointRecordByPhoneNumber`,
      body
    );
  }
}
