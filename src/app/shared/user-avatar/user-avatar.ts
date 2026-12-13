import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { AvatarColors, avatarColorsForUid } from '../avatar-colors';

@Component({
  selector: 'app-user-avatar',
  templateUrl: './user-avatar.html',
  styleUrl: './user-avatar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIcon],
})
export class UserAvatar {
  readonly identity = input('');
  readonly uid = input('');
  readonly initials = computed(() => userInitials(this.identity()));
  readonly colors = computed<AvatarColors>(() => avatarColorsForUid(this.uid()));
}

function userInitials(identity: string): string {
  const name = identity.trim().split('@')[0] ?? '';
  const parts = name.split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 0) return '';
  return parts.length > 1
    ? `${parts[0][0]}${parts.at(-1)?.[0] ?? ''}`.toUpperCase()
    : parts[0].slice(0, 2).toUpperCase();
}
