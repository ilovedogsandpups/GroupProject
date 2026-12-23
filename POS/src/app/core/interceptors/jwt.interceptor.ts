import { Injectable } from '@angular/core';
import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
} from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, throwError } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { JwtAuthService } from '../services/jwt-auth.service';
import { PosSessionService } from '../services/pos-session.service';

@Injectable()
export class JwtInterceptor implements HttpInterceptor {
  constructor(
    private readonly jwtAuth: JwtAuthService,
    private readonly posSession: PosSessionService,
    private readonly router: Router
  ) {}

  intercept(
    req: HttpRequest<unknown>,
    next: HttpHandler
  ): Observable<HttpEvent<unknown>> {
    if (req.url.includes('/api/JWTToken/Post')) {
      return next.handle(req);
    }

    const token = this.jwtAuth.getToken();
    const authReq = token ? this.attachToken(req, token) : req;

    return next.handle(authReq).pipe(
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401) {
          return this.jwtAuth.refreshToken().pipe(
            switchMap((newToken) =>
              next.handle(this.attachToken(req, newToken))
            ),
            catchError((refreshErr) => {
              this.jwtAuth.clear();
              this.posSession.clearAll();
              this.router.navigate(['/login']);
              return throwError(() => refreshErr);
            })
          );
        }
        return throwError(() => error);
      })
    );
  }

  private attachToken(
    req: HttpRequest<unknown>,
    token: string
  ): HttpRequest<unknown> {
    return req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`,
      },
    });
  }
}
