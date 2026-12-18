import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Component, OnDestroy, OnInit, PLATFORM_ID, effect, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AppLanguageService } from '../../core/i18n/app-language.service';
import { StudioPreviewMessage, StudioPreviewService } from '../../core/interface/studio-preview.service';
import { CabinetThemeService } from '../../core/theme/cabinet-theme.service';
import { PREVIEW_EDITING_STYLE, StudioPreviewEditing } from './studio-preview-editing';
import { PAGE_TEXT_STYLE, PageTextEditing } from './studio-page-text-editing';

/** Controls that only open or close the phone menu; they keep working so the drawer can be previewed. */
const PASS_THROUGH = '.menu-nav-item, .shell-backdrop, [data-studio-part="sidebar-toggle"], [data-studio-part="sidebar-close"], [data-studio-part="notification-toggle"], [data-studio-part="notification-close"]';

/**
 * Runs inside the studio's preview frame (/manager/preview/<screen>). It shows the real screen with the
 * draft the studio sends, turns clicks into block selection (nothing navigates or submits), outlines
 * the selected block, and lets texts be rewritten and things be dragged in place.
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
  private editing?: StudioPreviewEditing;
  private pageTexts?: PageTextEditing;
  private readonly router = inject(Router);
  private readonly language = inject(AppLanguageService);

  constructor() {
    this.preview.active.set(true);
    effect(() => this.cabinetTheme.setAccentOverride(this.preview.layout()?.accent ?? null));
    effect(() => this.outline(this.preview.selected()));
  }

  ngOnInit(): void {
    if (!this.browser) return;
    const color = new URLSearchParams(window.location.search).get('color');
    if (color) this.cabinetTheme.use(color);
    window.addEventListener('message', this.onMessage);
    this.document.addEventListener('click', this.onClick, true);
    this.document.addEventListener('contextmenu', this.onContextMenu, true);
    this.document.addEventListener('submit', this.block, true);
    this.highlight = this.document.createElement('style');
    this.document.head.appendChild(this.highlight);
    this.editing = new StudioPreviewEditing(this.document, (message) => this.post(message));
    this.document.addEventListener('dblclick', this.onDoubleClick, true);
    this.pageTexts = new PageTextEditing(this.document, this.language, (id, text) => {
      const screen = this.preview.screen();
      if (screen) this.post({ type: 'studio:part-change', screen, id, text });
    });
    this.outline(this.preview.selected());
    this.post({ type: 'studio:ready' });
  }

  ngOnDestroy(): void {
    if (!this.browser) return;
    window.removeEventListener('message', this.onMessage);
    this.document.removeEventListener('click', this.onClick, true);
    this.document.removeEventListener('contextmenu', this.onContextMenu, true);
    this.document.removeEventListener('submit', this.block, true);
    this.document.removeEventListener('dblclick', this.onDoubleClick, true);
    this.highlight?.remove();
    this.editing?.destroy();
    this.pageTexts?.destroy();
  }

  private readonly onMessage = (event: MessageEvent<StudioPreviewMessage>): void => {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    if (event.data?.type !== 'studio:state') return;
    this.preview.receive(event.data);
    this.editing?.update(event.data);
  };

  private readonly onClick = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('.studio-handle') || (target?.closest(PASS_THROUGH) && !target.closest('[data-studio-inline]'))) return;
    event.preventDefault();
    event.stopPropagation();
    // A menu link opens its page inside the preview; double-click its label to rename it.
    if (target && this.openPage(target)) return;
    if (target && this.pageTexts?.start(target, event.clientX, event.clientY)) return;
    if (target) this.editing?.click(target);
    const block = target?.closest('[data-studio-block]')?.getAttribute('data-studio-block');
    if (block) this.post({ type: 'studio:select', block });
  };

  private readonly onContextMenu = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    if (target && this.editing?.openPart(target)) {
      event.preventDefault();
      return;
    }
    const block = target?.closest('[data-studio-block]')?.getAttribute('data-studio-block');
    if (!block) return;
    event.preventDefault();
    this.post({ type: 'studio:select', block, settings: true });
  };

  private readonly onDoubleClick = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target?.closest('a[href]')) return;
    event.preventDefault();
    event.stopPropagation();
    this.editing?.click(target);
  };

  /** Shows the workspace page a link points to, at the same place under the preview path. */
  private openPage(target: Element): boolean {
    const link = target.closest<HTMLAnchorElement>('a[href]');
    if (!link) return false;
    const path = new URL(link.href, window.location.origin).pathname;
    const match = path.match(/^\/(doctor|secretaire)\/([a-z-]+)$/);
    const screen = this.preview.screen();
    if (!match || match[1] !== screen) return true;
    this.pageTexts?.finish(true);
    void this.router.navigate(['/manager/preview', screen, match[2]], { queryParamsHandling: 'preserve' });
    return true;
  }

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
      PREVIEW_EDITING_STYLE +
      PAGE_TEXT_STYLE +
      '[data-studio-block]{cursor:pointer}' +
      '[data-studio-block]:hover{outline:2px dashed rgba(22,137,232,.6);outline-offset:3px}' +
      (id ? `[data-studio-block="${id}"]{outline:2px solid #1689e8 !important;outline-offset:3px}` : '');
    if (id && id !== this.scrolledTo) {
      requestAnimationFrame(() => {
        const visible = Array.from(this.document.querySelectorAll(`[data-studio-block="${id}"]`))
          .find((element) => element.getClientRects().length > 0);
        visible?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    }
    this.scrolledTo = id;
  }
}
