import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { avatarColorsForUid } from '../avatar-colors';
import { UserAvatar } from './user-avatar';

describe('UserAvatar', () => {
  let fixture: ComponentFixture<UserAvatar>;
  let component: UserAvatar;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [UserAvatar] }).compileComponents();
    fixture = TestBed.createComponent(UserAvatar);
    component = fixture.componentInstance;
  });

  it('derives initials from a name or email and uses the UID palette', () => {
    fixture.componentRef.setInput('identity', 'Sembeth Example');
    fixture.componentRef.setInput('uid', 'authentik-user-1');
    fixture.detectChanges();

    expect(component.initials()).toBe('SE');
    expect(component.colors()).toEqual(avatarColorsForUid('authentik-user-1'));

    fixture.componentRef.setInput('identity', 'mary.jane@example.com');
    fixture.detectChanges();
    expect(component.initials()).toBe('MJ');
  });

  it('shows a person icon when no identity is available', () => {
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('mat-icon')?.textContent?.trim()).toBe('person');
  });
});
