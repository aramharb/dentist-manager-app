import { Component } from '@angular/core';

/** Sample content for the same movable outlet that renders workspace pages. */
@Component({
  selector: 'app-studio-sample-page',
  template: `
    <section class="sample" aria-hidden="true">
      <div class="rows" aria-hidden="true">
        @for (row of rows; track row) {
          <span class="row" [style.width.%]="row"></span>
        }
      </div>
    </section>
  `,
  styles: `
    .sample { display: grid; gap: 10px; padding: 24px; border: 1px dashed var(--line, #dce9f3); border-radius: 18px; background: var(--surface, #fff); }
    .rows { display: grid; gap: 10px; }
    .row { height: 14px; border-radius: 8px; background: color-mix(in srgb, var(--muted, #5f7284) 16%, transparent); }
  `,
})
export class StudioSamplePageComponent {
  readonly rows = [92, 76, 84, 58, 70];
}
