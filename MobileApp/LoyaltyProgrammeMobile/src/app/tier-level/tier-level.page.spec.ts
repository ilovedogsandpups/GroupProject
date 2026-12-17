import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TierLevelPage } from './tier-level.page';

describe('TierLevelPage', () => {
  let component: TierLevelPage;
  let fixture: ComponentFixture<TierLevelPage>;

  beforeEach(() => {
    fixture = TestBed.createComponent(TierLevelPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
