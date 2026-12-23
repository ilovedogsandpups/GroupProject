import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionService } from '../services/session.service';

/**
 * Redirects unauthenticated users (no in-memory member session) to the login page.
 */
export const authGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  const router = inject(Router);
  if (session.hasMemberSession()) {
    return true;
  }
  return router.createUrlTree(['/login']);
};
