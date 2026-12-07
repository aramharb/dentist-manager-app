import { Component } from '@angular/core';

/**
 * Stands in for the page content inside a previewed workspace. The studio edits the frame around the
 * pages (menu, header, banner, indicators); each page keeps its own content.
 */
@Component({
  selector: 'app-studio-sample-page',
  template: `
    <section class="sample" aria-label="Contenu de la page">
      <p class="eyebrow">Contenu de la page</p>
      <h2>Chaque page garde son propre contenu</h2>
      <p>Le studio change le cadre autour des pages : menu, en-tête, bannière et indicateurs.</p>
      <div class="rows" aria-hidden="true">
        @for (row of rows; track row) {
          <span class="row" [style.width.%]="row"></span>
        }
      </div>
    </section>
  `,
  styles: `
    .sample { display: grid; gap: 10px; padding: 24px; border: 1px dashed var(--line, #dce9f3); border-radius: 18px; background: var(--surface, #fff); }
    .eyebrow { margin: 0; font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--muted, #5f7284); }
    h2 { margin: 0; font-size: 20px; }
    p { margin: 0; color: var(--muted, #5f7284); }
    .rows { display: grid; gap: 10px; margin-top: 10px; }
    .row { height: 14px; border-radius: 8px; background: color-mix(in srgb, var(--muted, #5f7284) 16%, transparent); }
  `,
})
export class StudioSamplePageComponent {
  readonly rows = [92, 76, 84, 58, 70];
}
