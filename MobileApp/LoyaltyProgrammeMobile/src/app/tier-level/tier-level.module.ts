import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular/lazy';

import { TierLevelPageRoutingModule } from './tier-level-routing.module';

import { TierLevelPage } from './tier-level.page';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    TierLevelPageRoutingModule
  ],
  declarations: [TierLevelPage]
})
export class TierLevelPageModule {}
