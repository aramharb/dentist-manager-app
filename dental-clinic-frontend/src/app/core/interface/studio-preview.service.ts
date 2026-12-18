import { Injectable, computed, signal } from '@angular/core';
import { ElementPosition, InterfaceScreen, ScreenLayout, WorkspaceDevice } from './interface.models';

/** Path under which the studio frames the real screens (see app.routes.ts). */
export const STUDIO_PREVIEW_PATH = '/manager/preview/';

/** What the studio sends to its preview frame each time the draft changes. */
export interface StudioPreviewState {
  type: 'studio:state';
  screen: InterfaceScreen;
  layout: ScreenLayout;
  selected: string | null;
  /** Blocks that can be dragged to another place. */
  movable: string[];
  /** Longest allowed length of each text of the screen. */
  limits: Record<string, number>;
  device?: WorkspaceDevice;
  images?: Record<number, string>;
}

export interface StudioPartSelection {
  id: string;
  label: string;
  value: string | null;
  image?: boolean;
}

export interface StudioPartSelect extends StudioPartSelection {
  type: 'studio:part-select';
}

export interface StudioPartMove {
  type: 'studio:part-move';
  screen: InterfaceScreen;
  device: WorkspaceDevice;
  id: string;
  position: ElementPosition;
}

export interface StudioPartChange {
  type: 'studio:part-change';
  screen: InterfaceScreen;
  id: string;
  text?: string;
  hidden?: boolean;
}

export interface StudioPreviewReady {
  type: 'studio:ready';
}

export interface StudioPreviewSelect {
  type: 'studio:select';
  block: string;
  settings?: boolean;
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
  | StudioPartSelect
  | StudioPartMove
  | StudioPartChange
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
  readonly selected = computed(() => this.state()?.selected ?? null);
  readonly images = computed(() => this.state()?.images ?? {});

  /** The draft layout of a screen, when this window previews that screen. */
  layoutFor(screen: InterfaceScreen): ScreenLayout | null {
    return this.active() && this.screen() === screen ? this.layout() : null;
  }

  receive(state: StudioPreviewState): void {
    this.state.set(state);
  }
}
