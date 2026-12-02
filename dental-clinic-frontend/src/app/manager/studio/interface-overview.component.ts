import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { INTERFACE_DEFAULTS, INTERFACE_SCREENS, InterfaceScreen } from '../../core/interface/interface.models';
import { StudioApiService, StudioState } from './studio-api.service';
import { SCREEN_AUDIENCE, SCREEN_NAMES } from './studio-edits';

const DESCRIPTIONS: Record<InterfaceScreen, string> = {
  login: "Photo, marque du cabinet, texte d'accueil et lien vers l'espace client.",
  doctor: 'Menu latéral, cartes du menu, titre, bannière et indicateurs.',
  secretaire: 'Menu latéral, cartes du menu, titre et bannière.',
};

/** The manager's "Interface" tab: one card per editable screen, opening it in the studio. */
@Component({
  selector: 'app-interface-overview',
  imports: [RouterLink],
  template: `
    <section class="intro">
      <div>
        <h2>Ce que voit votre équipe, écran par écran</h2>
        <p>
          Ouvrez un écran pour le voir en entier, puis changez sa photo, ses textes et l'ordre de ses blocs. Vos
          modifications restent en brouillon : l'équipe ne les voit pas avant leur publication.
        </p>
      </div>
      @if (state(); as current) {
        <p class="summary">
          <span class="dot" [class.draft]="current.changedScreens.length"></span>
          {{ current.changedScreens.length ? current.changedScreens.length + ' écran(s) modifié(s) en brouillon' : 'Brouillon identique à la version en ligne' }}
          · {{ current.liveVersion ? 'version ' + current.liveVersion + ' en ligne' : "interface d'origine en ligne" }}
        </p>
      }
    </section>

    @if (error()) {
      <p class="error" role="alert">{{ error() }} <button type="button" class="ghost-button" (click)="load()">Réessayer</button></p>
    }

    <section class="screens" aria-label="Écrans modifiables">
      @for (card of cards(); track card.screen) {
        <article class="screen-card">
          <div class="thumb" aria-hidden="true" [class.login]="card.screen === 'login'">
            @if (card.screen === 'login') {
              <span class="thumb-left"><i class="round"></i><i></i><i class="short"></i></span>
              <span class="thumb-right"><i class="badge"></i><i></i><i class="field"></i><i class="field"></i><i class="cta"></i></span>
            } @else {
              <span class="thumb-side"><i class="cta"></i><i></i><i></i><i></i><i></i></span>
              <span class="thumb-main"><i class="short"></i><span class="cards"><i></i><i></i><i></i><i></i></span><i class="page"></i></span>
            }
          </div>
          <div class="card-body">
            <div class="card-title">
              <h3>{{ card.name }}</h3>
              <span class="pill" [class.draft]="card.changed">{{ card.changed ? 'Modifié en brouillon' : card.live ? 'Publié' : "Interface d'origine" }}</span>
            </div>
            <p class="muted">{{ card.description }}</p>
            <dl>
              <dt>Visible par</dt>
              <dd>{{ card.audience }}</dd>
              <dt>Contenu</dt>
              <dd>{{ card.contents }}</dd>
            </dl>
            <a class="open" routerLink="/manager/studio" [queryParams]="{ screen: card.screen }">
              Ouvrir dans le studio
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </a>
          </div>
        </article>
      }
    </section>

    <section class="rules">
      <article>
        <h3>Vous pouvez modifier</h3>
        <ul>
          <li><strong>La photo</strong> de la page de connexion.</li>
          <li><strong>Les textes</strong> : noms, titres, intitulés, message de bannière.</li>
          <li><strong>L'ordre</strong> des blocs, des entrées de menu et des cartes chiffrées.</li>
          <li><strong>L'affichage</strong> : masquer un bloc pour un rôle sans le supprimer.</li>
          <li><strong>Le style</strong> de chaque écran : couleur d'accent et lignes de séparation.</li>
        </ul>
      </article>
      <article>
        <h3>Toujours protégé</h3>
        <ul>
          <li><strong>Les champs de connexion</strong> restent toujours visibles.</li>
          <li><strong>Les dossiers des patients</strong> : le studio change la présentation, jamais les données.</li>
          <li><strong>Les autres cabinets</strong> gardent leur propre interface.</li>
        </ul>
      </article>
    </section>
  `,
  styles: `
    :host { display: grid; gap: 20px; }
    h2, h3, p { margin: 0; }
    .intro { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px; }
    .intro h2 { font-size: 24px; }
    .intro p { max-width: 640px; margin-top: 6px; color: var(--muted, #5f7284); }
    .summary { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--mint, #19b985); }
    .dot.draft { background: var(--amber, #f59e0b); }
    .error { color: var(--danger, #ef4444); }
    .screens { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 18px; }
    .screen-card { display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--line, #dce9f3); border-radius: 18px; background: var(--surface-solid, #fff); }
    .thumb { display: flex; gap: 8px; height: 150px; padding: 16px; background: var(--surface-soft, #eef3f8); border-bottom: 1px solid var(--line, #dce9f3); }
    .thumb > span { display: flex; flex-direction: column; gap: 6px; padding: 10px; border-radius: 10px; background: var(--surface-solid, #fff); border: 1px solid var(--line, #dce9f3); }
    .thumb i { display: block; height: 7px; border-radius: 4px; background: var(--line, #dce9f3); }
    .thumb .short { width: 55%; }
    .thumb .round { width: 44px; height: 44px; border-radius: 50%; align-self: center; }
    .thumb .badge { width: 16px; height: 16px; border-radius: 5px; background: var(--primary, #1689e8); }
    .thumb .field { height: 13px; background: transparent; border: 1px solid var(--line, #dce9f3); }
    .thumb .cta { height: 12px; background: var(--primary, #1689e8); }
    .thumb-left, .thumb-right { flex: 1; justify-content: center; }
    .thumb-side { width: 28%; }
    .thumb-main { flex: 1; }
    .thumb .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
    .thumb .cards i { height: 24px; border-top: 2px solid var(--primary, #1689e8); }
    .thumb .page { flex: 1; }
    .card-body { display: flex; flex-direction: column; gap: 10px; flex: 1; padding: 16px 18px 18px; }
    .card-title { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .card-title h3 { font-size: 17px; }
    .pill { padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 700; white-space: nowrap; background: color-mix(in srgb, var(--mint, #19b985) 16%, transparent); }
    .pill.draft { background: color-mix(in srgb, var(--amber, #f59e0b) 20%, transparent); }
    .muted { color: var(--muted, #5f7284); font-size: 14px; }
    dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0; font-size: 13px; }
    dt { color: var(--muted, #5f7284); }
    dd { margin: 0; font-weight: 600; }
    .open { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; margin-top: auto; border: 1.5px solid var(--primary, #1689e8); border-radius: 12px; color: var(--primary-dark, #0f67c0); font-weight: 600; text-decoration: none; }
    .open:hover { background: var(--primary, #1689e8); color: var(--on-primary, #fff); }
    .rules { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 18px; }
    .rules article { padding: 18px 20px; border: 1px solid var(--line, #dce9f3); border-radius: 18px; background: var(--surface-solid, #fff); }
    .rules h3 { margin-bottom: 10px; font-size: 15px; }
    .rules ul { display: grid; gap: 8px; margin: 0; padding-left: 18px; font-size: 14px; }
  `,
})
export class InterfaceOverviewComponent implements OnInit {
  private readonly api = inject(StudioApiService);
  readonly state = signal<StudioState | null>(null);
  readonly error = signal('');

  readonly cards = computed(() => {
    const state = this.state();
    return INTERFACE_SCREENS.map((screen) => {
      const defaults = INTERFACE_DEFAULTS[screen];
      const contents = [`${defaults.blocks.length} blocs`];
      if (defaults.nav.length) contents.push(`${defaults.nav.length} entrées de menu`);
      if (defaults.stats.length) contents.push(`${defaults.stats.length} indicateurs`);
      return {
        screen,
        name: SCREEN_NAMES[screen],
        description: DESCRIPTIONS[screen],
        audience: SCREEN_AUDIENCE[screen].charAt(0).toUpperCase() + SCREEN_AUDIENCE[screen].slice(1),
        contents: contents.join(' · '),
        changed: !!state?.changedScreens.includes(screen),
        live: !!state?.liveVersion,
      };
    });
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.error.set('');
    this.api.state().subscribe({
      next: (state) => this.state.set(state),
      error: (error: HttpErrorResponse) =>
        this.error.set(error.status === 0 ? 'Le serveur est injoignable.' : "L'état de l'interface n'a pas pu être chargé."),
    });
  }
}
