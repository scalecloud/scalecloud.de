import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { MatToolbar, MatToolbarRow } from '@angular/material/toolbar';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { MatMenuTrigger, MatMenu, MatMenuItem } from '@angular/material/menu';
import { Auth } from 'src/app/core/auth/auth';
import { UserAvatar } from 'src/app/shared/user-avatar/user-avatar';
import { environment } from 'src/environments/environment';

@Component({
    selector: 'app-header',
    templateUrl: './header.html',
    styleUrl: './header.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatToolbar, MatToolbarRow, MatIcon, MatButton, RouterLink, RouterLinkActive, MatMenuTrigger, MatMenu, MatMenuItem, UserAvatar]
})
export class Header {
  readonly auth = inject(Auth);
  readonly accountSettingsUrl = `${environment.oidc.authentikUrl}/if/user/#/settings;%7B%22page%22:%22page-credentials%22,%22ak-user-settings-mfa-page%22:0%7D`;
  private readonly router = inject(Router);

  login() {
    this.auth.login(this.router.url);
  }

  logout() {
    this.auth.logout();
  }

}