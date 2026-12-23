import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiService } from './api.service';
import { SessionService } from './session.service';

export interface EmailLogin {
  Email: string;
  Password: string;
}

export interface RegisterMemberParam {
  Name: string;
  Email: string;
  PhoneNumber: string;
  ReferralBy?: string | null;
  Password: string;
  Birthday?: string | null;
  EmailSubcribe?: string | null;
  Image?: string | null;
  ImageByte?: string | null;
}

interface JwtTokenResponse {
  SuccessToken?: string;
  token?: string;
  accessToken?: string;
}

/**
 * Handles JWT authentication and member login/registration against the Swagger API.
 * Uses SessionService (in-memory only, no localStorage).
 */
@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly session = inject(SessionService);

  private extractToken(res: unknown): string | null {
    if (typeof res === 'string' && res.trim().length > 0) {
      return res.trim();
    }
    if (res && typeof res === 'object') {
      const obj = res as JwtTokenResponse;
      const candidate = obj.SuccessToken || obj.token || obj.accessToken;
      if (typeof candidate === 'string' && candidate.trim().length > 0) {
        return candidate.trim();
      }
    }
    return null;
  }

  /**
   * Authenticates with UserName and Password query parameters and stores the JWT token in memory.
   */
  login(userName: string, password: string): Observable<string> {
    return this.api
      .post<unknown>('/api/JWTToken/Post', null, {
        params: { UserName: userName, Password: password },
      })
      .pipe(
        map((res) => {
          const token = this.extractToken(res);
          if (!token) {
            throw new Error('Authentication token missing in response.');
          }
          this.setToken(token);
          return token;
        })
      );
  }

  /**
   * Ensures a valid API JWT Bearer token exists in memory before protected API calls.
   */
  ensureAppToken(): Observable<string> {
    const existing = this.getToken();
    if (existing) {
      return of(existing);
    }
    return this.login(environment.apiAuth.userName, environment.apiAuth.password);
  }

  /**
   * Member login via POST /api/MemberLogin/CheckEmailPassword.
   */
  memberLogin<T = unknown>(payload: EmailLogin): Observable<T> {
    return this.ensureAppToken().pipe(
      switchMap(() =>
        this.api.post<T>('/api/MemberLogin/CheckEmailPassword', payload)
      )
    );
  }

  /**
   * Resolves a member's Email from PhoneNumber via FindMemberByPhone, then verifies password.
   */
  memberLoginByPhone<T = unknown>(phone: string, password: string): Observable<T> {
    const trimmed = phone.trim();
    const normalized = trimmed.startsWith('+60') ? `0${trimmed.slice(3)}` : trimmed;

    return this.ensureAppToken().pipe(
      switchMap(() =>
        this.api
          .post<{ Email?: string; email?: string; data?: { Email?: string; email?: string } }>(
            '/api/ManageMember/FindMemberByPhone',
            { PhoneNumber: normalized }
          )
          .pipe(
            catchError(() =>
              this.api.post<{ Email?: string; email?: string; data?: { Email?: string; email?: string } }>(
                '/api/ManageMember/FindMemberByPhone',
                { PhoneNumber: trimmed }
              )
            )
          )
      ),
      switchMap((memberRes) => {
        const email =
          memberRes?.Email ||
          memberRes?.email ||
          memberRes?.data?.Email ||
          memberRes?.data?.email;
        if (!email) {
          return throwError(() => ({
            status: 404,
            error: { message: 'No member account found for this phone number.' },
          }));
        }
        return this.api.post<T>('/api/MemberLogin/CheckEmailPassword', {
          Email: email,
          Password: password,
        });
      })
    );
  }

  /**
   * Member registration via POST /api/MemberLogin/RegisterMember.
   */
  registerMember<T = unknown>(payload: RegisterMemberParam): Observable<T> {
    return this.ensureAppToken().pipe(
      switchMap(() =>
        this.api.post<T>('/api/MemberLogin/RegisterMember', payload)
      )
    );
  }

  getUser<T = unknown>(): Observable<T> {
    return this.api.get<T>('/api/JWTToken/GetUser');
  }

  setToken(token: string): void {
    this.session.setToken(token);
  }

  getToken(): string | null {
    return this.session.getToken();
  }

  isAuthenticated(): boolean {
    return !!this.getToken();
  }

  logout(): void {
    this.session.clearAll();
  }
}
