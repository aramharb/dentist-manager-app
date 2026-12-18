import { Location, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { EMPTY, catchError, forkJoin, map, switchMap } from 'rxjs';
import { StudioPreviewService } from '../core/interface/studio-preview.service';
import { WorkspaceElementDirective } from '../core/interface/workspace-element.directive';
import { WorkspaceInterfaceService } from '../core/interface/workspace-interface.service';
import { CabinetBranding, ClientApiService, cabinetImageUrl } from './api/client-api.service';

const SECTIONS: Record<string, string> = {
  hero: 'Accueil', services: 'Services', gallery: 'Galerie', pricing: 'Tarifs',
  about: 'Le cabinet', testimonials: 'Témoignages', faq: 'FAQ', contact: 'Contact',
};

const SERVICES = [
  { id: 'checkup', name: 'Bilan dentaire', description: 'Un premier rendez-vous pour faire le point et discuter des prochaines étapes.', photo: 'bilan_dentaire' },
  { id: 'whitening', name: 'Blanchiment des dents', description: 'Échangez avec le cabinet sur les options qui conviennent à votre situation.', photo: 'blanchiment' },
  { id: 'orthodontics', name: 'Orthodontie', description: 'Découvrez les possibilités d’accompagnement pour l’alignement des dents.', photo: 'orthodentie' },
  { id: 'implants', name: 'Implants dentaires', description: 'Rencontrez l’équipe pour discuter d’un projet de remplacement dentaire.', photo: 'implant_dentaire' },
  { id: 'cleaning', name: 'Détartrage et nettoyage', description: 'Prenez rendez-vous pour l’entretien et le suivi de votre santé bucco-dentaire.', photo: 'detartrage' },
  { id: 'children', name: 'Dentisterie pédiatrique', description: 'Une consultation pour accompagner les enfants et répondre aux questions des parents.', photo: 'pediatrie_dentaire' },
];

const PRICES = [
  { id: 'consultation', title: 'Consultation', description: 'Premier rendez-vous ou contrôle.' },
  { id: 'hygiene', title: 'Hygiène dentaire', description: 'Un rendez-vous pour l’entretien de votre sourire.' },
  { id: 'treatment', title: 'Plan de soins', description: 'Un devis adapté après évaluation au cabinet.' },
];

const GALLERY = [
  { id: 'room', name: 'Salle de soins', src: '/clinical/clinic-room.webp' },
  { id: 'team', name: 'Équipe du cabinet', src: '/clinical/clinic-team.webp' },
  { id: 'visit', name: 'Consultation', src: '/clinical/clinic-consultation.webp' },
];

const QUESTIONS = [
  { id: 'booking', question: 'Comment prendre rendez-vous ?', answer: 'Ouvrez la prise de rendez-vous en ligne pour choisir un créneau et transmettre votre demande au cabinet.' },
  { id: 'first-visit', question: 'Que prévoir pour ma première visite ?', answer: 'Prévoyez vos documents utiles et apportez les informations que vous souhaitez partager avec le cabinet.' },
  { id: 'quote', question: 'Comment obtenir un devis ?', answer: 'Contactez le cabinet pour discuter de votre demande et des modalités de prise en charge.' },
];

@Component({
  selector: 'app-client-workspace',
  imports: [NgTemplateOutlet, RouterLink, WorkspaceElementDirective],
  providers: [WorkspaceInterfaceService],
  templateUrl: './client-workspace.component.html',
  styleUrl: './client-workspace.component.css',
})
export class ClientWorkspaceComponent implements OnInit {
  readonly iface = inject(WorkspaceInterfaceService);
  private readonly preview = inject(StudioPreviewService);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ClientApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly title = inject(Title);
  private readonly location = inject(Location);
  readonly cabinet = signal<CabinetBranding | null>(null);
  readonly cabinetId = signal<number | null>(null);
  readonly previewName = signal('');
  readonly loading = signal(true);
  readonly error = signal('');
  readonly lightbox = signal<{ src: string; alt: string } | null>(null);
  readonly sections = SECTIONS;
  readonly services = SERVICES;
  readonly prices = PRICES;
  readonly gallery = GALLERY;
  readonly questions = QUESTIONS;
  readonly name = computed(() => this.cabinet()?.name || this.previewName() || 'Votre cabinet');
  readonly accent = computed(() => this.iface.layout().accent ?? this.cabinet()?.primaryColor ?? '#0b6397');
  readonly navigation = computed(() => this.iface.blocks('page')
    .filter((id) => !this.iface.layout().elements?.['section-' + id]?.hidden));
  readonly phone = computed(() => this.text('contact-phone', this.cabinet()?.phoneNumber ?? ''));
  readonly email = computed(() => this.text('contact-email', this.cabinet()?.email ?? ''));
  readonly address = computed(() => this.text('contact-address', this.cabinet()?.address ?? ''));
  readonly tel = computed(() => {
    const number = this.phone().replace(/[\s().-]/g, '');
    return /^\+?\d{5,18}$/.test(number) ? 'tel:' + number : null;
  });
  readonly mail = computed(() => /^[^\s?&#]+@[^\s?&#]+\.[^\s?&#]+$/.test(this.email()) ? 'mailto:' + this.email() : null);
  readonly mapLink = computed(() => this.address() ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(this.address()) : null);

  ngOnInit(): void {
    this.iface.useClientLayout(null);
    if (this.preview.active()) {
      const query = this.route.snapshot.queryParamMap;
      const id = this.parseId(query.get('cabinetId'));
      this.cabinetId.set(id);
      this.previewName.set(query.get('name') ?? '');
      this.loading.set(false);
      if (id) this.api.cabinet(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (cabinet) => this.cabinet.set(cabinet),
        error: () => undefined,
      });
      return;
    }

    this.route.paramMap.pipe(
      map((params) => this.parseId(params.get('id'))),
      switchMap((id) => {
        this.cabinetId.set(id);
        this.cabinet.set(null);
        this.iface.useClientLayout(null);
        this.error.set('');
        this.loading.set(!!id);
        if (!id) {
          this.error.set('Cabinet introuvable.');
          return EMPTY;
        }
        return forkJoin({ cabinet: this.api.cabinet(id), page: this.api.clientWorkspace(id) }).pipe(
          catchError((failure: HttpErrorResponse) => {
            this.loading.set(false);
            this.error.set(failure.status === 404 ? 'Ce cabinet est indisponible.' : 'Impossible de charger ce cabinet.');
            return EMPTY;
          }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ cabinet, page }) => {
      this.cabinet.set(cabinet);
      this.iface.useClientLayout(page);
      this.title.setTitle(cabinet.name);
      this.loading.set(false);
    });
  }

  text(id: string, fallback: string): string {
    return this.iface.elementText(id, fallback);
  }

  sectionHref(section: string): string {
    return this.location.prepareExternalUrl(`/clinics/${this.cabinetId()}#${section}`);
  }

  photo(id: string, fallback: string): string {
    const image = this.iface.layout().elements?.[id]?.imageId;
    if (!image) return fallback;
    if (this.preview.active()) return this.preview.images()[image] ?? fallback;
    return `/api/public/cabinets/${this.cabinetId()}/workspace/images/${image}`;
  }

  cover(): string {
    const cabinet = this.cabinet();
    return cabinet?.hasCover ? cabinetImageUrl(cabinet, 'cover') : '/clinical/clinic-room.webp';
  }

  logo(): string {
    const cabinet = this.cabinet();
    return cabinet?.hasLogo ? cabinetImageUrl(cabinet, 'logo') : '/clinical/clinic-room.webp';
  }

  openPhoto(dialog: HTMLDialogElement, id: string, src: string, alt: string): void {
    this.lightbox.set({ src: this.photo(id, src), alt: this.text(id, alt) });
    dialog.showModal();
  }

  private parseId(value: string | null): number | null {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }
}
