import { Injectable } from '@angular/core';
import { HttpBackend, HttpClient, HttpParams } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { map, tap, timeout } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

interface JwtTokenResponse {
  SuccessToken: string;
  TokenMinutes: string;
  TokenRoles: string;
}

@Injectable({
  providedIn: 'root',
})
export class JwtAuthService {
  private readonly rawHttp: HttpClient;
  private token: string | null = null;
  private apiUserName: string | null = null;
  private apiPassword: string | null = null;

  constructor(handler: HttpBackend) {
    this.rawHttp = new HttpClient(handler);
  }

  loginApi(userName: string, password: string): Observable<string> {
    const params = new HttpParams()
      .set('UserName', userName.trim())
      .set('Password', password);

    return this.rawHttp
      .post<JwtTokenResponse>(`${environment.apiBaseUrl}/api/JWTToken/Post`, null, {
        params,
      })
      .pipe(
        timeout(15000),
        map((res) => {
          const token : string | null = res?.SuccessToken?.trim();
          if (!token || token.toLowerCase() ===  'No Token'.toLowerCase()) {
            throw new Error('Invalid API credentials.');
          }
          return token;
        }),
        tap((token) => {
          this.token = token;
          this.apiUserName = userName.trim();
          this.apiPassword = password;
        })
      );
  }

  getToken(): string | null {
    return this.token;
  }

  hasToken(): boolean {
    return !!this.token;
  }

  refreshToken(): Observable<string> {
    if (!this.apiUserName || !this.apiPassword) {
      return throwError(() => new Error('No API credentials in memory.'));
    }
    return this.loginApi(this.apiUserName, this.apiPassword);
  }

  clear(): void {
    this.token = null;
    this.apiUserName = null;
    this.apiPassword = null;
  }
}
