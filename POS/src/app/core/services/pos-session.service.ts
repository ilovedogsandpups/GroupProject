import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { MemberDetails, MerchantProfile } from '../models/pos.models';

@Injectable({
  providedIn: 'root',
})
export class PosSessionService {
  private readonly merchantSubject = new BehaviorSubject<MerchantProfile | null>(null);
  private readonly customerSubject = new BehaviorSubject<MemberDetails | null>(null);

  readonly merchant$ = this.merchantSubject.asObservable();
  readonly customer$ = this.customerSubject.asObservable();

  get merchant(): MerchantProfile | null {
    return this.merchantSubject.value;
  }

  get customer(): MemberDetails | null {
    return this.customerSubject.value;
  }

  setMerchant(merchant: MerchantProfile): void {
    this.merchantSubject.next(merchant);
  }

  setCustomer(customer: MemberDetails | null): void {
    this.customerSubject.next(customer);
  }

  updateCustomerPoints(newPoints: number): void {
    const current = this.customerSubject.value;
    if (current) {
      this.customerSubject.next({ ...current, Point: newPoints });
    }
  }

  clearCustomer(): void {
    this.customerSubject.next(null);
  }

  clearAll(): void {
    this.customerSubject.next(null);
    this.merchantSubject.next(null);
  }
}
