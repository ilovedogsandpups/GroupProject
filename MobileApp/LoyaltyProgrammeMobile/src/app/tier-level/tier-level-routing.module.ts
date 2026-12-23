import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { TierLevelPage } from './tier-level.page';

const routes: Routes = [
  {
    path: '',
    component: TierLevelPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class TierLevelPageRoutingModule {}
