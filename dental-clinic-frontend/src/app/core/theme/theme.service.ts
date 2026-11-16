import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

const THEME_KEY = 'dental-clinic-theme';
const SIDEBAR_KEY = 'dental-clinic-sidebar-collapsed';

/** Owns the light/dark theme and the desktop sidebar state, shared by every workspace. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  readonly dark = signal(this.read(THEME_KEY) === 'dark' || (this.read(THEME_KEY) === null && this.read('doctor-theme') === 'dark'));
  readonly sidebarCollapsed = signal(this.read(SIDEBAR_KEY) === '1');

  constructor() {
    this.apply();
  }

  toggleTheme(): void {
    this.dark.update((value) => !value);
    this.write(THEME_KEY, this.dark() ? 'dark' : 'light');
    this.apply();
  }

  toggleSidebar(): void {
    this.sidebarCollapsed.update((value) => !value);
    this.write(SIDEBAR_KEY, this.sidebarCollapsed() ? '1' : '0');
  }

  private apply(): void {
    const root = this.document.documentElement;
    root.setAttribute('data-theme', this.dark() ? 'dark' : 'light');
  }

  private read(key: string): string | null {
    try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; }
  }

  private write(key: string, value: string): void {
    try { globalThis.localStorage?.setItem(key, value); } catch { /* storage unavailable */ }
  }
}
