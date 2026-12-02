import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Component, OnDestroy, OnInit, PLATFORM_ID, effect, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { StudioPreviewMessage, StudioPreviewService } from '../../core/interface/studio-preview.service';
import { CabinetThemeService } from '../../core/theme/cabinet-theme.service';

/** Controls that only open or close the phone menu; they keep working so the drawer can be previewed. */
const PASS_THROUGH = '.menu-nav-item, .shell-backdrop';

/**
 * Runs inside the studio's preview frame (/manager/preview/<screen>). It shows the real screen with the
 * draft the studio sends, turns clicks into block selection (nothing navigates or submits), and outlines
 * the selected block.
 */
@Component({
  selector: 'app-studio-preview-host',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class StudioPreviewHostComponent implements OnInit, OnDestroy {
  private readonly preview = inject(StudioPreviewService);
  private readonly cabinetTheme = inject(CabinetThemeService);
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private highlight?: HTMLStyleElement;
  private scrolledTo: string | null = null;

  constructor() {
    this.preview.active.set(true);
    effect(() => this.cabinetTheme.setAccentOverride(this.preview.layout()?.accent ?? null));
    effect(() => this.outline(this.preview.selected()));
  }

  ngOnInit(): void {
    if (!this.browser) return;
    window.addEventListener('message', this.onMessage);
    this.document.addEventListener('click', this.onClick, true);
    this.document.addEventListener('submit', this.block, true);
    this.highlight = this.document.createElement('style');
    this.document.head.appendChild(this.highlight);
    this.outline(this.preview.selected());
    this.post({ type: 'studio:ready' });
  }

  ngOnDestroy(): void {
    if (!this.browser) return;
    window.removeEventListener('message', this.onMessage);
    this.document.removeEventListener('click', this.onClick, true);
    this.document.removeEventListener('submit', this.block, true);
    this.highlight?.remove();
  }

  private readonly onMessage = (event: MessageEvent<StudioPreviewMessage>): void => {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    if (event.data?.type === 'studio:state') this.preview.receive(event.data);
  };

  private readonly onClick = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(PASS_THROUGH)) return;
    event.preventDefault();
    event.stopPropagation();
    const block = target?.closest('[data-studio-block]')?.getAttribute('data-studio-block');
    if (block) this.post({ type: 'studio:select', block });
  };

  private readonly block = (event: Event): void => {
    event.preventDefault();
    event.stopPropagation();
  };

  private post(message: StudioPreviewMessage): void {
    if (window.parent !== window) window.parent.postMessage(message, window.location.origin);
  }

  private outline(selected: string | null): void {
    if (!this.highlight) return;
    const id = selected && /^[a-z-]+$/.test(selected) ? selected : null;
    this.highlight.textContent =
      '[data-studio-block]{cursor:pointer}' +
      '[data-studio-block]:hover{outline:2px dashed rgba(22,137,232,.6);outline-offset:3px}' +
      (id ? `[data-studio-block="${id}"]{outline:2px solid #1689e8 !important;outline-offset:3px}` : '');
    if (id && id !== this.scrolledTo) {
      requestAnimationFrame(() =>
        this.document.querySelector(`[data-studio-block="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
      );
    }
    this.scrolledTo = id;
  }
}
