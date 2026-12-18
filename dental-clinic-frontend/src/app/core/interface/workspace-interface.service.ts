import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { AppLanguageService } from '../i18n/app-language.service';
import { isPlatformBrowser } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SessionService } from '../auth/session.service';
import { CabinetThemeService } from '../theme/cabinet-theme.service';
import { StudioPreviewService } from './studio-preview.service';
import {
  InterfaceScreen,
  ItemState,
  PublishedInterface,
  ScreenLayout,
  WorkspaceDevice,
  arrangeItems,
  defaultLayout,
  isBlockVisible,
  layoutText,
  visibleBlocks,
} from './interface.models';

/**
 * The live studio layout of the signed-in doctor's or secretary's workspace. Until it is loaded, and
 * whenever nothing has been published, the defaults apply, so the workspace looks as it always did.
 */
@Injectable({ providedIn: 'root' })
export class WorkspaceInterfaceService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);
  private readonly cabinetTheme = inject(CabinetThemeService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly preview = inject(StudioPreviewService);
  private readonly viewport = signal<WorkspaceDevice>('desktop');
  readonly device = this.viewport.asReadonly();

  private readonly screenSignal = signal<InterfaceScreen>('doctor');
  private readonly published = signal<PublishedInterface | null>(null);
  private loadedFor: number | null = null;

  /** The layout in use for the current workspace. */
  readonly layout = computed<ScreenLayout>(() => {
    const draft = this.preview.layoutFor(this.screenSignal());
    if (draft) return draft;
    const published = this.published();
    return published?.screen === this.screenSignal() ? published.layout : defaultLayout(this.screenSignal());
  });

  readonly dividers = computed(() => this.layout().dividers);

  /** True inside the studio's preview frame. */
  readonly previewing = computed(() => this.preview.active());

  constructor() {
    // Page texts rewritten for this cabinet (any text of any page, keyed by its original wording).
    const language = inject(AppLanguageService);
    effect(() => {
      const texts: Record<string, string> = {};
      for (const [id, element] of Object.entries(this.layout().elements ?? {})) {
        if (id.startsWith('txt-') && element.text) texts[id] = element.text;
      }
      language.setCabinetTexts(texts);
    });
    if (isPlatformBrowser(this.platformId)) {
      const resize = () => this.viewport.set(window.innerWidth <= 600 ? 'phone' : window.innerWidth <= 900 ? 'tablet' : 'desktop');
      resize();
      window.addEventListener('resize', resize);
      inject(DestroyRef).onDestroy(() => window.removeEventListener('resize', resize));
    }
    this.session.currentUser$.pipe(takeUntilDestroyed()).subscribe((user) => {
      if (this.screenSignal() === 'client') return;
      if (user?.id === this.loadedFor) return;
      this.loadedFor = null;
      this.published.set(null);
      this.cabinetTheme.setAccentOverride(null);
    });
  }

  useClientLayout(layout: PublishedInterface | null): void {
    this.screenSignal.set('client');
    this.published.set(layout);
  }

  /** Called by a workspace shell; fetches the layout once per signed-in user. */
  load(screen: InterfaceScreen): void {
    this.screenSignal.set(screen);
    // The studio's preview frame draws the manager's draft, sent by the studio itself.
    if (this.preview.active()) return;
    const user = this.session.currentUser;
    if (!isPlatformBrowser(this.platformId) || !user || user.id === this.loadedFor) return;
    this.loadedFor = user.id;
    this.http.get<PublishedInterface>('/api/interface/me').subscribe({
      next: (result) => {
        if (this.loadedFor !== user.id) return;
        this.published.set(result);
        this.cabinetTheme.setAccentOverride(result.layout.accent ?? null);
      },
      // The workspace keeps its default look if the layout cannot be read.
      error: () => undefined,
    });
  }

  /** The manager's wording for a text, or the app's own wording. */
  text(key: string, fallback?: string): string {
    return this.layout().texts[key] ?? fallback ?? layoutText(this.screenSignal(), this.layout(), key);
  }

  elementText(id: string, fallback: string): string {
    return this.layout().elements?.[id]?.text ?? fallback;
  }

  /** True when the manager wrote this text: the app's translation must leave it as written. */
  isCustom(key: string): boolean {
    return key in this.layout().texts;
  }

  shows(blockId: string): boolean {
    return isBlockVisible(this.layout(), blockId);
  }

  blocks(area: string): string[] {
    return visibleBlocks(this.screenSignal(), this.layout(), area);
  }

  nav<T extends { id: string }>(items: T[]): T[] {
    return arrangeItems(items, this.layout().nav);
  }

  stats<T extends { id: string }>(items: T[]): T[] {
    return arrangeItems(items, this.layout().stats as ItemState[]);
  }
}
