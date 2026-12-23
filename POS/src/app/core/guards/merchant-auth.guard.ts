import { Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';
import { JwtAuthService } from '../services/jwt-auth.service';
import { PosSessionService } from '../services/pos-session.service';

@Injectable({
  providedIn: 'root',
})
export class MerchantAuthGuard implements CanActivate {
  constructor(
    private readonly jwtAuth: JwtAuthService,
    private readonly posSession: PosSessionService,
    private readonly router: Router
  ) {}

  canActivate(): boolean | UrlTree {
    if (this.jwtAuth.hasToken() && this.posSession.merchant) {
      return true;
    }
    return this.router.createUrlTree(['/login']);
  }
}
