import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { SessionService } from '../auth/session.service';
import { CabinetThemeService } from '../theme/cabinet-theme.service';
import { StudioPreviewService } from './studio-preview.service';
import {
  InterfaceScreen,
  ItemState,
  PublishedInterface,
  ScreenLayout,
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
    this.session.currentUser$.subscribe((user) => {
      if (user?.id === this.loadedFor) return;
      this.loadedFor = null;
      this.published.set(null);
      this.cabinetTheme.setAccentOverride(null);
    });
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
  text(key: string): string {
    return layoutText(this.screenSignal(), this.layout(), key);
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
