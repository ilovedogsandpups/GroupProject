import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { MerchantAuthGuard } from './core/guards/merchant-auth.guard';

const routes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full',
  },
  {
    path: 'login',
    loadChildren: () =>
      import('./login/login.module').then((m) => m.LoginPageModule),
  },
  {
    path: 'find-customer',
    canActivate: [MerchantAuthGuard],
    loadChildren: () =>
      import('./pages/find-customer/find-customer.module').then(
        (m) => m.FindCustomerPageModule
      ),
  },
  {
    path: 'sale-points',
    canActivate: [MerchantAuthGuard],
    loadChildren: () =>
      import('./pages/sale-points/sale-points.module').then(
        (m) => m.SalePointsPageModule
      ),
  },
  {
    path: 'vouchers',
    canActivate: [MerchantAuthGuard],
    loadChildren: () =>
      import('./pages/vouchers/vouchers.module').then(
        (m) => m.VouchersPageModule
      ),
  },
  {
    path: 'transactions',
    canActivate: [MerchantAuthGuard],
    loadChildren: () =>
      import('./pages/transactions/transactions.module').then(
        (m) => m.TransactionsPageModule
      ),
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules }),
  ],
  exports: [RouterModule],
})
export class AppRoutingModule {}
