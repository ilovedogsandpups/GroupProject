import { TestBed } from '@angular/core/testing';
import { Unlock } from './unlock';

describe('Unlock', () => {
  let service: Unlock;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(Unlock);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
