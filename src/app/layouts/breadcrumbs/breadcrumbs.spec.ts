import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { Breadcrumbs } from './breadcrumbs';
import { Log } from 'src/app/core/logging/log';
import { SubscriptionNavigationClient } from 'src/app/core/subscription-navigation/subscription-navigation-client';

@Component({ template: '', standalone: true })
class TestPage {}

describe('Breadcrumbs', () => {
  it('builds linked breadcrumbs from active route metadata', async () => {
    await TestBed.configureTestingModule({
      imports: [Breadcrumbs],
      providers: [
        {
          provide: SubscriptionNavigationClient,
          useValue: {
            subscriptions: signal([]),
            openCloudSubscriptions: signal([]),
            getSubscriptions: vi.fn().mockReturnValue(of([])),
            getOpenCloudSubscriptions: vi.fn().mockReturnValue(of([])),
          },
        },
        { provide: Log, useValue: { error: vi.fn() } },
        provideRouter([
          {
            path: 'dashboard',
            data: { breadcrumb: 'Dashboard' },
            children: [
              {
                path: 'subscription/:subscriptionID',
                data: { breadcrumb: 'Subscription' },
                children: [
                  { path: '', component: TestPage },
                  { path: 'add-seat', data: { breadcrumb: 'Add seat' }, component: TestPage },
                ],
              },
            ],
          },
        ]),
      ],
    }).compileComponents();

    await TestBed.inject(Router).navigateByUrl('/dashboard/subscription/sub-1/add-seat');
    const fixture = TestBed.createComponent(Breadcrumbs);
    fixture.detectChanges();

    const breadcrumb = fixture.nativeElement.querySelector('nav[aria-label="Breadcrumb"]');
    const links: HTMLAnchorElement[] = Array.from(breadcrumb.querySelectorAll('a'));

    expect(links.map(link => link.textContent?.trim())).toEqual(['Dashboard', 'Subscription']);
    expect(links.map(link => link.getAttribute('href'))).toEqual([
      '/dashboard',
      '/dashboard/subscription/sub-1',
    ]);
    expect(breadcrumb.querySelector('.breadcrumb-separator')?.textContent?.trim()).toBe('chevron_right');
    expect(breadcrumb.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('Add seat');
  });

  it('shows a cross-product subscription switcher on subscription breadcrumbs', async () => {
    const subscriptions = signal([
      { id: 'sub-1', customName: 'Personal', productName: 'Pro Plan', productType: 'Synology' },
      { id: 'sub-2', productName: 'OpenCloud Pro', productType: 'OpenCloud' },
    ]);
    const openCloudSubscriptions = signal([{ id: 'sub-2' }]);
    await TestBed.configureTestingModule({
      imports: [Breadcrumbs],
      providers: [
        {
          provide: SubscriptionNavigationClient,
          useValue: {
            subscriptions,
            openCloudSubscriptions,
            getSubscriptions: vi.fn().mockReturnValue(of(subscriptions())),
            getOpenCloudSubscriptions: vi.fn().mockReturnValue(of(openCloudSubscriptions())),
          },
        },
        { provide: Log, useValue: { error: vi.fn() } },
        provideRouter([
          {
            path: 'dashboard',
            data: { breadcrumb: 'Subscriptions' },
            children: [
              { path: 'subscription/:subscriptionID', data: { breadcrumb: 'Details' }, component: TestPage },
            ],
          },
        ]),
      ],
    }).compileComponents();

    await TestBed.inject(Router).navigateByUrl('/dashboard/subscription/sub-1');
    const fixture = TestBed.createComponent(Breadcrumbs);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const breadcrumb = fixture.nativeElement.querySelector('nav[aria-label="Breadcrumb"]');
    expect(breadcrumb.querySelector('.breadcrumb-switch')?.textContent).toContain('Personal');
    expect(breadcrumb.querySelector('.breadcrumb-switch')?.getAttribute('aria-current')).toBe('page');
    expect(fixture.componentInstance.subscriptionRoute(subscriptions()[1])).toEqual([
      '/dashboard/opencloud',
      'sub-2',
    ]);
    expect(fixture.componentInstance.subscriptionMenuLabel(subscriptions()[0])).toBe('Personal (Synology)');
  });
});