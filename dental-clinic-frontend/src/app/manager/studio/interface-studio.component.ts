import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import {
  DEFAULT_TEXTS,
  ElementLayout,
  STUDIO_ELEMENT_ID,
  STUDIO_ELEMENT_TEXT_LIMIT,
  WORKSPACE_SCREENS,
  InterfaceLayout,
  InterfaceScreen,
  ItemState,
  MIN_ACCENT_CONTRAST,
  ScreenLayout,
  contrastWithWhite,
  defaultLayout,
  layoutText,
} from '../../core/interface/interface.models';
import { STUDIO_PREVIEW_PATH, StudioPartSelection, StudioPreviewMessage, StudioPreviewMove, StudioPreviewState } from '../../core/interface/studio-preview.service';
import { AdminCabinetService, Cabinet } from '../../admin/admin-user.service';
import { SessionService } from '../../core/auth/session.service';
import { StudioApiService } from './studio-api.service';
import { CLINIC_ICONS } from '../../secretaire/shared/clinic-icon/clinic-icon.component';
import {
  ACCENT_SWATCHES,
  AREA_NAMES,
  BLOCK_INFO,
  NAV_LABELS,
  RegistryScreen,
  RegistryText,
  SCREEN_AUDIENCE,
  SCREEN_NAMES,
  STAT_LABELS,
  TEXT_LABELS,
  areaBlocks,
  areaOf,
  changedScreens,
  moveBlock,
  moveItem,
  setBlockVisible,
  setItemVisible,
  setText,
} from './studio-edits';

type Device = 'desktop' | 'tablet' | 'phone';
type SaveStatus = 'loading' | 'saved' | 'pending' | 'saving' | 'error' | 'conflict';
type ItemList = 'nav' | 'stats';

const DEVICES: Record<Device, { label: string; width: number; height: number }> = {
  desktop: { label: 'Ordinateur', width: 1366, height: 860 },
  tablet: { label: 'Tablette', width: 820, height: 1080 },
  phone: { label: 'Téléphone', width: 390, height: 844 },
};

const AUTOSAVE_DELAY_MS = 800;
const HISTORY_LIMIT = 80;
/** Keystrokes in the same field within this time are undone together. */
const TYPING_MERGE_MS = 1500;

/**
 * The interface studio previews the actual staff workspaces and edits their cabinet's draft.
 * Every change goes into the cabinet's draft (saved automatically); staff only see published versions.
 */
@Component({
  selector: 'app-interface-studio',
  imports: [RouterLink],
  // Its own instance: the cabinet chosen by an admin must not stick to the manager's pages.
  providers: [StudioApiService],
  templateUrl: './interface-studio.component.html',
  styleUrl: './interface-studio.component.css',
})
export class InterfaceStudioComponent implements OnInit, OnDestroy {
  private readonly api = inject(StudioApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly cabinets = inject(AdminCabinetService);
  private readonly session = inject(SessionService);
  /** Set when an admin edits a cabinet; null for the manager (own cabinet). */
  readonly adminCabinetId = Number(this.route.snapshot.paramMap.get('id')) || null;
  private readonly adminCabinet = signal<Cabinet | null>(null);
  private readonly ownCabinetName = this.session.currentUser?.cabinetName || 'votre cabinet';
  readonly cabinetId = this.adminCabinetId ?? this.session.currentUser?.cabinetId ?? null;
  readonly cabinetName = computed(() => (this.adminCabinetId ? (this.adminCabinet()?.name ?? '…') : this.ownCabinetName));
  readonly backLink = this.adminCabinetId ? ['/admin/cabinets', this.adminCabinetId] : ['/manager'];
  readonly backQuery = { tab: this.adminCabinetId ? 'screens' : 'interface' };
  readonly publishing = signal(false);

  readonly screens = WORKSPACE_SCREENS;
  readonly screenNames = SCREEN_NAMES;
  readonly devices = Object.entries(DEVICES).map(([id, device]) => ({ id: id as Device, ...device }));
  readonly swatches = ACCENT_SWATCHES;
  readonly areaNames = AREA_NAMES;

  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');
  private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
  private readonly settings = viewChild<ElementRef<HTMLElement>>('settings');

  readonly registry = signal<Partial<Record<InterfaceScreen, RegistryScreen>>>({});
  readonly draft = signal<InterfaceLayout | null>(null);
  readonly live = signal<InterfaceLayout | null>(null);
  readonly liveVersion = signal<number | null>(null);
  readonly screen = signal<Exclude<InterfaceScreen, 'login'>>('doctor');
  readonly device = signal<Device>('desktop');
  readonly selected = signal<string | null>(null);
  readonly selectedPart = signal<StudioPartSelection | null>(null);
  readonly partTextLimit = STUDIO_ELEMENT_TEXT_LIMIT;
  readonly partIcons = CLINIC_ICONS;
  readonly uploadingImage = signal(false);
  readonly imageError = signal('');
  private readonly imageUrls = signal<Record<number, string>>({});
  private readonly requestedImages = new Set<number>();
  private destroyed = false;
  readonly partLayout = computed(() => {
    const part = this.selectedPart();
    return part ? this.layout()?.elements?.[part.id] : undefined;
  });
  readonly hiddenParts = computed(() => Object.entries(this.layout()?.elements ?? {})
    .filter(([, element]) => element.hidden).map(([id]) => id));
  readonly status = signal<SaveStatus>('loading');
  readonly statusMessage = signal('');
  readonly loadError = signal('');
  readonly canUndo = signal(false);
  readonly canRedo = signal(false);
  readonly customAccent = signal('');
  private readonly frameReady = signal(false);
  private readonly stageWidth = signal(0);

  /** Which row of the layers panel or of a list is being dragged. */
  dragging: { list: 'blocks' | ItemList; id: string; area?: string } | null = null;
  dropTarget: string | null = null;

  private revision = 0;
  private past: InterfaceLayout[] = [];
  private future: InterfaceLayout[] = [];
  private lastEdit = { key: '', at: 0 };
  private saveTimer?: ReturnType<typeof setTimeout>;
  private saving = false;
  private resaveWhenDone = false;
  private resizeObserver?: ResizeObserver;

  readonly layout = computed(() => this.draft()?.[this.screen()] ?? null);
  readonly changed = computed(() => {
    const draft = this.draft();
    const live = this.live();
    return draft && live ? changedScreens(draft, live).filter((screen) => screen !== 'login') : [];
  });
  readonly audience = computed(() => SCREEN_AUDIENCE[this.screen()]);
  readonly previewSrc = computed(() => {
    // An admin has no cabinet of their own, so the preview is told which colour to use.
    const color = this.adminCabinet()?.primaryColor;
    const query = new URLSearchParams();
    if (color) query.set('color', color);
    if (this.screen() === 'client' && this.cabinetId) {
      query.set('cabinetId', String(this.cabinetId));
      query.set('name', this.cabinetName());
    }
    const suffix = query.size ? `?${query}` : '';
    return this.sanitizer.bypassSecurityTrustResourceUrl(`${STUDIO_PREVIEW_PATH}${this.screen()}${suffix}`);
  });
  readonly canPublish = computed(() => this.status() === 'saved' && !this.publishing() && this.changed().includes(this.screen()));
  readonly frameSize = computed(() => DEVICES[this.device()]);
  readonly scale = computed(() => {
    const available = this.stageWidth() - 32;
    return available > 0 ? Math.min(1, available / this.frameSize().width) : 1;
  });

  /** The layers panel: each area of the screen with its blocks in display order. */
  readonly areas = computed(() => {
    const screen = this.screen();
    const layout = this.layout();
    const registry = this.registry()[screen];
    if (!layout || !registry) return [];
    const areas = [...new Set(registry.blocks.map((block) => block.area))];
    return areas.map((area) => {
      const blocks = areaBlocks(screen, layout, area);
      return {
        id: area,
        name: AREA_NAMES[area] ?? area,
        blocks: blocks.map((state, index) => {
          const def = registry.blocks.find((block) => block.id === state.id);
          const info = BLOCK_INFO[screen][state.id];
          const movable = !def?.pinned && blocks.length > 1;
          return {
            id: state.id,
            name: info?.name ?? state.id,
            kind: info?.kind ?? '',
            visible: state.visible,
            locked: !!def?.locked,
            movable,
            index,
            canUp: movable && index > 0,
            canDown: movable && index < blocks.length - 1,
          };
        }),
      };
    });
  });

  readonly selectedBlock = computed(() => {
    const id = this.selected();
    for (const area of this.areas()) {
      const block = area.blocks.find((candidate) => candidate.id === id);
      if (block) {
        return {
          ...block,
          area: area.name,
          areaSize: area.blocks.length,
          lockNote: BLOCK_INFO[this.screen()][block.id]?.lockNote ?? '',
        };
      }
    }
    return null;
  });

  /** Text fields of the selected block. */
  readonly fields = computed(() => {
    const screen = this.screen();
    const layout = this.layout();
    const block = this.selected();
    const registry = this.registry()[screen];
    if (!layout || !block || !registry) return [];
    return (BLOCK_INFO[screen][block]?.texts ?? [])
      .map((key) => registry.texts.find((text) => text.key === key))
      .filter((text): text is RegistryText => !!text)
      .map((text) => {
        const value = layoutText(screen, layout, text.key);
        return {
          key: text.key,
          label: TEXT_LABELS[text.key] ?? text.key,
          value,
          placeholder: DEFAULT_TEXTS[screen][text.key] || 'Écrivez le message à afficher',
          custom: text.key in layout.texts,
          max: text.maxLength,
          multiline: text.multiline,
          length: [...value].length,
        };
      });
  });

  /** Menu entries (nav block) or indicators (stats block) of the selected block. */
  readonly items = computed(() => {
    const screen = this.screen();
    const layout = this.layout();
    const block = this.selected();
    if (!layout || (block !== 'nav' && block !== 'stats')) return null;
    const list: ItemList = block;
    const states = layout[list];
    if (!states.length) return null;
    const labels = list === 'nav' ? NAV_LABELS[screen] : STAT_LABELS;
    return {
      list,
      title: list === 'nav' ? 'Entrées du menu' : 'Cartes chiffrées',
      hint:
        list === 'nav'
          ? 'Ordre du menu latéral ; sur téléphone, les 4 premières vont dans la barre du bas.'
          : 'Ordre des cartes au-dessus des pages (la page d’accueil affiche déjà les siennes).',
      entries: states.map((item, index) => ({
        id: item.id,
        label: layout.texts[`${list}:${item.id}`] ?? labels[item.id] ?? item.id,
        visible: item.visible,
        canUp: index > 0,
        canDown: index < states.length - 1,
        index,
      })),
    };
  });

  readonly accent = computed(() => this.layout()?.accent ?? null);
  readonly customAccentProblem = computed(() => {
    const value = this.customAccent().trim();
    if (!value) return '';
    if (!/^#[0-9A-Fa-f]{6}$/.test(value)) return 'Écrivez la couleur comme #1689E8.';
    if (contrastWithWhite(value) < MIN_ACCENT_CONTRAST) return 'Trop claire : un texte blanc dessus serait difficile à lire.';
    return '';
  });

  readonly statusLabel = computed(() => {
    switch (this.status()) {
      case 'loading':
        return 'Chargement…';
      case 'pending':
        return 'Modifications en cours…';
      case 'saving':
        return 'Enregistrement…';
      case 'error':
        return 'Non enregistré';
      case 'conflict':
        return 'Modifié ailleurs';
      default:
        return 'Brouillon enregistré';
    }
  });

  constructor() {
    // Keeps the preview frame in step with the draft and selection.
    effect(() => {
      const layout = this.layout();
      const selected = this.selected();
      if (!layout || !this.frameReady()) return;
      if (this.screen() === 'client') {
        for (const part of Object.values(layout.elements ?? {})) {
          if (part.imageId) this.loadImage(part.imageId);
        }
      }
      const state: StudioPreviewState = {
        type: 'studio:state',
        screen: this.screen(),
        layout,
        selected,
        device: this.device(),
        images: this.screen() === 'client' ? this.imageUrls() : undefined,
        movable: this.areas().flatMap((area) => area.blocks.filter((block) => block.movable).map((block) => block.id)),
        limits: Object.fromEntries((this.registry()[this.screen()]?.texts ?? []).map((text) => [text.key, text.maxLength])),
      };
      this.frame()?.nativeElement.contentWindow?.postMessage(state, window.location.origin);
    });
    effect(() => {
      const element = this.stage()?.nativeElement;
      if (!element || this.resizeObserver || typeof ResizeObserver === 'undefined') return;
      // Measured once right away too: the observer only reports once the browser has laid the page out.
      // A zero width (page hidden or not laid out yet) keeps the last real one.
      const measure = (width: number) => width > 0 && this.stageWidth.set(width);
      measure(element.clientWidth - 32);
      this.resizeObserver = new ResizeObserver((entries) => measure(entries[0].contentRect.width));
      this.resizeObserver.observe(element);
    });
  }

  ngOnInit(): void {
    const requested = this.route.snapshot.queryParamMap.get('screen');
    if (requested === 'doctor' || requested === 'secretaire' || requested === 'client') this.screen.set(requested);
    if (!this.browser) return;
    window.addEventListener('message', this.onFrameMessage);
    if (this.adminCabinetId) {
      this.api.useCabinet(this.adminCabinetId);
      this.cabinets.list().subscribe({
        next: (cabinets) => {
          const cabinet = cabinets.find((candidate) => candidate.id === this.adminCabinetId) ?? null;
          if (cabinet?.primaryColor || (cabinet && this.screen() === 'client')) this.frameReady.set(false);
          this.adminCabinet.set(cabinet);
        },
        error: () => undefined,
      });
    }
    this.load();
  }

  ngOnDestroy(): void {
    if (!this.browser) return;
    this.destroyed = true;
    Object.values(this.imageUrls()).forEach((url) => URL.revokeObjectURL(url));
    window.removeEventListener('message', this.onFrameMessage);
    this.resizeObserver?.disconnect();
    // Leaving the studio sends the last changes right away instead of waiting for the timer.
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.save();
    }
  }

  load(): void {
    this.status.set('loading');
    this.loadError.set('');
    forkJoin({ state: this.api.state(), registry: this.api.registry() }).subscribe({
      next: ({ state, registry }) => {
        this.registry.set(Object.fromEntries(registry.map((screen) => [screen.screen, screen])));
        this.draft.set(state.draft);
        this.live.set(state.live);
        this.liveVersion.set(state.liveVersion);
        this.revision = state.revision;
        this.past = [];
        this.future = [];
        this.syncHistoryFlags();
        this.status.set('saved');
        this.statusMessage.set('');
      },
      error: (error: HttpErrorResponse) => {
        this.status.set('error');
        this.loadError.set(this.errorMessage(error, "Le studio n'a pas pu être chargé."));
      },
    });
  }

  /** Puts the current screen of the saved draft online. */
  publish(): void {
    const screen = this.screen();
    if (!this.canPublish()) return;
    if (!confirm(`Publier « ${SCREEN_NAMES[screen]} » ? ${SCREEN_AUDIENCE[screen]} verront ces changements.`)) return;
    this.publishing.set(true);
    this.statusMessage.set('');
    this.api.publish([screen]).subscribe({
      next: (state) => {
        this.publishing.set(false);
        this.live.set(state.live);
        this.liveVersion.set(state.liveVersion);
      },
      error: (error: HttpErrorResponse) => {
        this.publishing.set(false);
        alert(this.errorMessage(error, "La publication n'a pas abouti."));
      },
    });
  }

  // ------------------------------------------------------------------ navigation

  pickScreen(screen: Exclude<InterfaceScreen, 'login'>): void {
    if (screen === this.screen()) return;
    this.frameReady.set(false);
    this.screen.set(screen);
    this.selected.set(null);
    this.selectedPart.set(null);
    this.customAccent.set('');
    void this.router.navigate([], { queryParams: { screen }, replaceUrl: true });
  }

  select(block: string | null): void {
    this.selectedPart.set(null);
    this.selected.set(block);
  }

  isChanged(screen: typeof WORKSPACE_SCREENS[number]): boolean {
    return this.changed().includes(screen);
  }

  // ------------------------------------------------------------------ edits

  toggleBlock(id: string, visible: boolean): void {
    this.edit((layout) => setBlockVisible(layout, id, visible));
  }

  moveBlockTo(id: string, toIndex: number): void {
    const screen = this.screen();
    this.edit((layout) => moveBlock(screen, layout, id, toIndex));
  }

  setText(key: string, value: string, screen = this.screen()): void {
    const fallback = DEFAULT_TEXTS[screen][key] ?? '';
    this.edit((layout) => setText(layout, key, value, fallback), `text:${screen}:${key}`, screen);
  }

  resetText(key: string): void {
    this.edit((layout) => setText(layout, key, '', ''));
  }

  toggleItem(list: ItemList, id: string, visible: boolean): void {
    this.edit((layout) => ({ ...layout, [list]: setItemVisible(layout[list], id, visible) }));
  }

  setPartText(id: string, text: string): void {
    const value = [...text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').trim()]
      .slice(0, STUDIO_ELEMENT_TEXT_LIMIT).join('');
    this.updatePart(id, (part) => ({ ...part, text: value || undefined }), `part-text:${id}`);
  }

  setPartHidden(id: string, hidden: boolean): void {
    this.updatePart(id, (part) => ({ ...part, hidden }));
  }

  resetPartPosition(id: string): void {
    this.updatePart(id, (part) => {
      const positions = { ...part.positions };
      delete positions[this.device()];
      return { ...part, positions };
    });
  }

  resetPartImage(id: string): void {
    this.updatePart(id, (part) => ({ ...part, imageId: undefined }));
  }

  uploadPartImage(id: string, input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.screen() !== 'client' || this.uploadingImage()) return;
    this.imageError.set('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      this.imageError.set('Choisissez une image JPEG, PNG ou WebP de 2 Mo maximum.');
      return;
    }
    this.uploadingImage.set(true);
    this.api.uploadImage(file).subscribe({
      next: ({ id: imageId }) => {
        this.uploadingImage.set(false);
        if (this.destroyed) return;
        this.imageUrls.update((urls) => ({ ...urls, [imageId]: URL.createObjectURL(file) }));
        this.requestedImages.add(imageId);
        this.updatePart(id, (part) => ({ ...part, imageId }), '', 'client');
      },
      error: (error: HttpErrorResponse) => {
        this.uploadingImage.set(false);
        this.imageError.set(this.errorMessage(error, "L’image n’a pas pu être ajoutée."));
      },
    });
  }

  private loadImage(imageId: number): void {
    if (this.requestedImages.has(imageId)) return;
    this.requestedImages.add(imageId);
    this.api.image(imageId).subscribe({
      next: (image) => {
        if (!this.destroyed) this.imageUrls.update((urls) => ({ ...urls, [imageId]: URL.createObjectURL(image) }));
      },
      error: () => this.imageError.set("Une image du brouillon n’a pas pu être chargée."),
    });
  }

  private updatePart(id: string, update: (current: ElementLayout) => ElementLayout, mergeKey = '', screen = this.screen()): void {
    if (!STUDIO_ELEMENT_ID.test(id)) return;
    this.edit((layout) => {
      const elements = { ...layout.elements };
      const next = update(elements[id] ?? {});
      if (next.hidden || next.text || next.imageId || Object.keys(next.positions ?? {}).length) elements[id] = next;
      else delete elements[id];
      return { ...layout, elements };
    }, mergeKey, screen);
  }

  moveItemTo(list: ItemList, id: string, toIndex: number): void {
    this.edit((layout) => {
      const items: ItemState[] = moveItem(layout[list], id, toIndex);
      return items === layout[list] ? layout : { ...layout, [list]: items };
    });
  }

  setAccent(hex: string | null): void {
    this.edit((layout) => (layout.accent === hex ? layout : { ...layout, accent: hex }));
  }

  applyCustomAccent(): void {
    const value = this.customAccent().trim().toUpperCase();
    if (!value || this.customAccentProblem()) return;
    this.setAccent(value);
  }

  setDividers(dividers: boolean): void {
    this.edit((layout) => ({ ...layout, dividers }));
  }

  resetScreen(): void {
    const screen = this.screen();
    if (!confirm(`Rétablir « ${SCREEN_NAMES[screen]} » tel qu'à l'origine ? Vous pourrez annuler.`)) return;
    this.edit(() => defaultLayout(screen));
  }

  undo(): void {
    const current = this.draft();
    const previous = this.past.pop();
    if (!current || !previous) return;
    this.future.push(current);
    this.restore(previous, current);
  }

  redo(): void {
    const current = this.draft();
    const next = this.future.pop();
    if (!current || !next) return;
    this.past.push(current);
    this.restore(next, current);
  }

  @HostListener('document:keydown', ['$event'])
  shortcuts(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable]')) return;
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) {
      event.preventDefault();
      this.undo();
    } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
      event.preventDefault();
      this.redo();
    }
  }

  @HostListener('window:beforeunload', ['$event'])
  warnUnsaved(event: BeforeUnloadEvent): void {
    if (this.status() === 'pending' || this.status() === 'saving' || this.status() === 'error') event.preventDefault();
  }

  // ------------------------------------------------------------------ drag and drop

  dragStart(event: DragEvent, list: 'blocks' | ItemList, id: string, area?: string): void {
    this.dragging = { list, id, area };
    event.dataTransfer?.setData('text/plain', id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  dragOver(event: DragEvent, list: 'blocks' | ItemList, id: string, area?: string): void {
    if (!this.dragging || this.dragging.list !== list || this.dragging.area !== area) return;
    event.preventDefault();
    this.dropTarget = id;
  }

  drop(event: DragEvent, list: 'blocks' | ItemList, toIndex: number, area?: string): void {
    const dragging = this.dragging;
    this.dragEnd();
    if (!dragging || dragging.list !== list || dragging.area !== area) return;
    event.preventDefault();
    if (list === 'blocks') this.moveBlockTo(dragging.id, toIndex);
    else this.moveItemTo(list, dragging.id, toIndex);
  }

  dragEnd(): void {
    this.dragging = null;
    this.dropTarget = null;
  }

  // ------------------------------------------------------------------ internals

  private readonly onFrameMessage = (event: MessageEvent<StudioPreviewMessage>): void => {
    const frameWindow = this.frame()?.nativeElement.contentWindow;
    if (event.origin !== window.location.origin || !frameWindow || event.source !== frameWindow) return;
    if (event.data?.type === 'studio:ready') this.frameReady.set(true);
    else if (event.data?.type === 'studio:part-select' && STUDIO_ELEMENT_ID.test(event.data.id)) {
      this.selectedPart.set(event.data);
      this.imageError.set('');
      this.settings()?.nativeElement.showPopover();
    }
    else if (event.data?.type === 'studio:part-move' && event.data.screen === this.screen()) {
      const { id, position, device } = event.data;
      if (device !== this.device() || ![position.x, position.y, position.width].every(Number.isFinite)) return;
      this.updatePart(id, (part) => ({ ...part, positions: { ...part.positions, [device]: position } }));
    }
    else if (event.data?.type === 'studio:part-change' && event.data.screen === this.screen()) {
      if (typeof event.data.text === 'string') this.setPartText(event.data.id, event.data.text);
      if (typeof event.data.hidden === 'boolean') this.setPartHidden(event.data.id, event.data.hidden);
    }
    else if (event.data?.type === 'studio:select') {
      this.selected.set(event.data.block);
      if (event.data.settings) {
        this.selectedPart.set(null);
        this.settings()?.nativeElement.showPopover();
      }
    }
    // A text still being typed when another screen is picked belongs to the screen it was typed on.
    else if (event.data?.type === 'studio:text' && event.data.screen !== 'login') {
      this.setText(event.data.key, event.data.value, event.data.screen);
    }
    else if (event.data?.type === 'studio:move') this.moveFromPreview(event.data);
    else if (event.data?.type === 'studio:history') event.data.redo ? this.redo() : this.undo();
  };

  /** Puts what was dragged in the preview where the thing it was dropped on is. */
  private moveFromPreview({ screen, list, id, targetId }: StudioPreviewMove): void {
    const layout = this.layout();
    if (!layout || screen !== this.screen()) return;
    if (list === 'blocks') {
      const siblings = areaBlocks(screen, layout, areaOf(screen, targetId));
      this.moveBlockTo(id, siblings.findIndex((block) => block.id === targetId));
      this.selected.set(id);
    } else {
      this.moveItemTo(list, id, layout[list].findIndex((item) => item.id === targetId));
      this.selected.set(list);
    }
  }

  /**
   * Applies a change to the current screen of the draft. Changes sharing a merge key (typing in one
   * field) are undone together.
   */
  private edit(change: (layout: ScreenLayout) => ScreenLayout, mergeKey = '', screen = this.screen()): void {
    const current = this.draft();
    if (!current || this.status() === 'conflict' || this.status() === 'loading') return;
    const updated = change(current[screen]);
    if (updated === current[screen]) return;
    const now = Date.now();
    const merges = !!mergeKey && mergeKey === this.lastEdit.key && now - this.lastEdit.at < TYPING_MERGE_MS;
    if (!merges) {
      this.past.push(current);
      if (this.past.length > HISTORY_LIMIT) this.past.shift();
    }
    this.future = [];
    this.lastEdit = { key: mergeKey, at: now };
    this.draft.set({ ...current, [screen]: updated });
    this.syncHistoryFlags();
    this.scheduleSave();
  }

  /** Puts a layout from the history back, showing the screen it changes. */
  private restore(layout: InterfaceLayout, current: InterfaceLayout): void {
    this.lastEdit = { key: '', at: 0 };
    const touched = changedScreens(layout, current).filter((screen) => screen !== 'login');
    if (touched.length && !touched.includes(this.screen())) this.pickScreen(touched[0]);
    this.draft.set(layout);
    this.syncHistoryFlags();
    this.scheduleSave();
  }

  private syncHistoryFlags(): void {
    this.canUndo.set(this.past.length > 0);
    this.canRedo.set(this.future.length > 0);
  }

  private scheduleSave(): void {
    this.status.set('pending');
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.save(), AUTOSAVE_DELAY_MS);
  }

  private save(): void {
    this.saveTimer = undefined;
    const draft = this.draft();
    if (!draft || this.status() === 'conflict') return;
    if (this.saving) {
      this.resaveWhenDone = true;
      return;
    }
    this.saving = true;
    this.status.set('saving');
    this.api.saveDraft(this.revision, draft).subscribe({
      next: (state) => {
        this.saving = false;
        this.revision = state.revision;
        this.live.set(state.live);
        this.liveVersion.set(state.liveVersion);
        if (this.resaveWhenDone || this.draft() !== draft) {
          this.resaveWhenDone = false;
          if (!this.saveTimer) this.save();
          return;
        }
        this.status.set('saved');
        this.statusMessage.set('');
      },
      error: (error: HttpErrorResponse) => {
        this.saving = false;
        this.resaveWhenDone = false;
        if (error.status === 409) {
          this.status.set('conflict');
          this.statusMessage.set(
            "L'interface a été modifiée dans une autre fenêtre. Vos dernières modifications ici n'ont pas été enregistrées : rechargez le studio pour voir la version la plus récente.",
          );
        } else {
          this.status.set('error');
          this.statusMessage.set(this.errorMessage(error, "Le brouillon n'a pas pu être enregistré."));
        }
      },
    });
  }

  private errorMessage(error: HttpErrorResponse, fallback: string): string {
    const messages = error.error?.messages;
    if (Array.isArray(messages) && messages.length) return messages.join(' ');
    if (error.status === 0) return 'Le serveur est injoignable.';
    if (error.status === 404) return `${fallback} Le serveur ne connaît pas cette adresse : redémarrez-le.`;
    if (error.status >= 500) return `${fallback} Erreur du serveur (${error.status}) : son journal en donne la cause.`;
    if (error.status === 400) return `${fallback} Le serveur a refusé le brouillon (400).`;
    if (error.status === 403) return "Vous n'avez pas le droit de modifier cette interface.";
    return fallback;
  }
}
