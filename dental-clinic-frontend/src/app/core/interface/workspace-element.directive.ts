import { DestroyRef, Directive, ElementRef, afterRenderEffect, computed, inject, input } from '@angular/core';
import { WorkspaceInterfaceService } from './workspace-interface.service';

/** Presentation controls shared by the live workspaces and the studio preview. */
@Directive({
  selector: '[studioPart]',
  host: {
    '[attr.data-studio-part]': 'studioPart() || null',
    '[attr.data-studio-part-label]': 'studioPartLabel() || null',
    '[attr.data-studio-part-value]': 'studioPartValue()',
    '[attr.data-studio-inline]': 'studioPartInline() ? "" : null',
    '[attr.data-studio-image]': 'studioPartImage() ? "" : null',
    '[attr.data-studio-hidden]': 'element()?.hidden ? "" : null',
    '[attr.data-no-translate]': 'element()?.text != null ? "" : null',
    '[class.studio-part-desktop]': 'positions()?.desktop',
    '[class.studio-part-tablet]': 'positions()?.tablet',
    '[class.studio-part-phone]': 'positions()?.phone',
    '[style.--studio-desktop-x.%]': 'positions()?.desktop?.x',
    '[style.--studio-desktop-y.%]': 'positions()?.desktop?.y',
    '[style.--studio-desktop-width.px]': 'positions()?.desktop?.width',
    '[style.--studio-desktop-page-y.px]': 'positions()?.desktop?.pageY',
    '[style.--studio-tablet-x.%]': 'positions()?.tablet?.x',
    '[style.--studio-tablet-y.%]': 'positions()?.tablet?.y',
    '[style.--studio-tablet-width.px]': 'positions()?.tablet?.width',
    '[style.--studio-tablet-page-y.px]': 'positions()?.tablet?.pageY',
    '[style.--studio-phone-x.%]': 'positions()?.phone?.x',
    '[style.--studio-phone-y.%]': 'positions()?.phone?.y',
    '[style.--studio-phone-width.px]': 'positions()?.phone?.width',
    '[style.--studio-phone-page-y.px]': 'positions()?.phone?.pageY',
  },
})
export class WorkspaceElementDirective {
  readonly studioPart = input.required<string>();
  readonly studioPartLabel = input('');
  readonly studioPartValue = input<string | null>(null);
  readonly studioPartInline = input(false);
  readonly studioPartImage = input(false);
  private readonly workspace = inject(WorkspaceInterfaceService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private anchor: Comment | null = null;
  readonly element = computed(() => this.workspace.layout().elements?.[this.studioPart()]);

  readonly positions = computed(() => this.element()?.positions);

  constructor() {
    // A placed control belongs to the workspace viewport, even if its original sidebar or
    // header is clipped, collapsed, or underneath another block. Its Angular view stays intact.
    afterRenderEffect({
      write: () => {
        const positioned = this.positions()?.[this.workspace.device()];
        if (!positioned) {
          this.anchor?.replaceWith(this.host);
          this.anchor = null;
          return;
        }
        if (this.anchor || !this.host.parentNode) return;
        const shell = this.host.closest('.secretary-shell, [data-studio-surface]');
        if (!shell || this.host.parentNode === shell) return;
        this.anchor = this.host.ownerDocument.createComment('workspace element');
        this.host.before(this.anchor);
        shell.appendChild(this.host);
      },
    });
    inject(DestroyRef).onDestroy(() => {
      if (!this.anchor) return;
      this.anchor.remove();
      this.host.remove();
    });
  }
}
