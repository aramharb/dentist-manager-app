import { Injectable, computed, signal } from '@angular/core';
import { InterfaceScreen, ScreenLayout } from './interface.models';

/** Path under which the studio frames the real screens (see app.routes.ts). */
export const STUDIO_PREVIEW_PATH = '/manager/preview/';

/** What the studio sends to its preview frame each time the draft changes. */
export interface StudioPreviewState {
  type: 'studio:state';
  screen: InterfaceScreen;
  layout: ScreenLayout;
  /** Address of the chosen login photo (a blob: URL of the studio window), null for the default picture. */
  photoUrl: string | null;
  selected: string | null;
  /** Blocks that can be dragged to another place. */
  movable: string[];
  /** Longest allowed length of each text of the screen. */
  limits: Record<string, number>;
}

export interface StudioPreviewReady {
  type: 'studio:ready';
}

export interface StudioPreviewSelect {
  type: 'studio:select';
  block: string;
}

/** A text rewritten directly in the preview. */
export interface StudioPreviewText {
  type: 'studio:text';
  screen: InterfaceScreen;
  key: string;
  value: string;
}

/** Something dragged onto the place of another in the preview. */
export interface StudioPreviewMove {
  type: 'studio:move';
  screen: InterfaceScreen;
  list: 'blocks' | 'nav' | 'stats';
  id: string;
  targetId: string;
}

/** Undo or redo asked from inside the preview. */
export interface StudioPreviewHistory {
  type: 'studio:history';
  redo: boolean;
}

export type StudioPreviewMessage =
  | StudioPreviewState
  | StudioPreviewReady
  | StudioPreviewSelect
  | StudioPreviewText
  | StudioPreviewMove
  | StudioPreviewHistory;

/** True when this window is a studio preview frame; such a window keeps no live session of its own. */
export function isStudioPreviewWindow(): boolean {
  return typeof window !== 'undefined' && window.location.pathname.startsWith(STUDIO_PREVIEW_PATH);
}

/**
 * Inside the studio's preview frame, the screens draw the manager's draft instead of the published
 * layout, with sample data instead of the cabinet's records. Outside the frame it stays inactive.
 */
@Injectable({ providedIn: 'root' })
export class StudioPreviewService {
  readonly active = signal(false);
  private readonly state = signal<StudioPreviewState | null>(null);

  readonly layout = computed(() => this.state()?.layout ?? null);
  readonly screen = computed(() => this.state()?.screen ?? null);
  readonly photoUrl = computed(() => this.state()?.photoUrl ?? null);
  readonly selected = computed(() => this.state()?.selected ?? null);

  /** The draft layout of a screen, when this window previews that screen. */
  layoutFor(screen: InterfaceScreen): ScreenLayout | null {
    return this.active() && this.screen() === screen ? this.layout() : null;
  }

  receive(state: StudioPreviewState): void {
    this.state.set(state);
  }
}
