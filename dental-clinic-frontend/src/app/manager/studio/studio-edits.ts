import {
  INTERFACE_DEFAULTS,
  InterfaceLayout,
  InterfaceScreen,
  ItemState,
  ScreenLayout,
  defaultLayout,
} from '../../core/interface/interface.models';

/** What the backend registry (GET /api/manager/interface/registry) says about each screen. */
export interface RegistryBlock {
  id: string;
  area: string;
  locked: boolean;
  pinned: boolean;
  defaultVisible: boolean;
}

export interface RegistryText {
  key: string;
  maxLength: number;
  multiline: boolean;
}

export interface RegistryScreen {
  screen: InterfaceScreen;
  blocks: RegistryBlock[];
  texts: RegistryText[];
  nav: string[];
  stats: string[];
  hasPhoto: boolean;
}

export const SCREEN_NAMES: Record<InterfaceScreen, string> = {
  client: 'Client Workspace',
  login: 'Page de connexion',
  doctor: 'Espace docteur',
  secretaire: 'Espace secrétaire',
};

export const SCREEN_AUDIENCE: Record<InterfaceScreen, string> = {
  client: 'les visiteurs du site',
  login: "toute l'équipe, avant connexion",
  doctor: 'vos docteurs',
  secretaire: 'vos secrétaires',
};

interface BlockInfo {
  name: string;
  kind: string;
  /** Texts edited from this block, in the order the settings panel lists them. */
  texts: string[];
  /** Why the block cannot be hidden or moved, when it cannot. */
  lockNote?: string;
}

const WORKSPACE_BLOCKS: Record<string, BlockInfo> = {
  brand: { name: 'Marque', kind: 'Logo et nom', texts: ['brandName', 'brandTagline'] },
  header: { name: 'Titre de la page', kind: 'Barre du haut', texts: ['title'] },
  brief: { name: 'Résumé du jour', kind: 'Carte du menu latéral', texts: ['briefEyebrow'] },
  nav: { name: 'Menu', kind: 'Navigation', texts: [] },
  owner: { name: 'Carte du docteur', kind: 'Carte du menu latéral', texts: ['ownerEyebrow'] },
  workspace: { name: 'Carte de la secrétaire', kind: 'Carte du menu latéral', texts: ['workspaceEyebrow'] },
  banner: { name: "Bannière d'annonce", kind: 'Message du cabinet', texts: ['banner'] },
  stats: { name: 'Indicateurs', kind: 'Cartes chiffrées', texts: [] },
};

export const BLOCK_INFO: Record<InterfaceScreen, Record<string, BlockInfo>> = {
  client: Object.fromEntries(Object.entries({
    hero: 'Accueil', services: 'Services', gallery: 'Galerie', pricing: 'Tarifs',
    about: 'Présentation', testimonials: 'Témoignages', faq: 'Questions fréquentes', contact: 'Contact',
  }).map(([id, name]) => [id, { name, kind: 'Section publique', texts: [] }])),
  login: {
    brand: { name: 'Marque du cabinet', kind: 'Texte', texts: ['brandName'] },
    photo: { name: 'Photo', kind: 'Image', texts: ['photoAlt'] },
    welcome: { name: "Texte d'accueil", kind: 'Titre et paragraphe', texts: ['welcomeTitle', 'welcomeText'] },
    form: {
      name: 'Formulaire de connexion',
      kind: 'Formulaire',
      texts: ['formTitle', 'formSubtitle', 'footnote'],
      lockNote: "L'identifiant et le mot de passe restent toujours visibles.",
    },
    patient: { name: 'Lien espace client', kind: 'Lien', texts: ['patientLink'], lockNote: 'Toujours sous le formulaire de connexion.' },
  },
  doctor: WORKSPACE_BLOCKS,
  secretaire: WORKSPACE_BLOCKS,
};

export const TEXT_LABELS: Record<string, string> = {
  brandName: 'Nom affiché',
  brandTagline: 'Sous-titre',
  title: 'Titre',
  briefEyebrow: 'Intitulé de la carte',
  ownerEyebrow: 'Intitulé de la carte',
  workspaceEyebrow: 'Intitulé de la carte',
  banner: 'Message',
  photoAlt: 'Description de la photo (lecteurs d’écran)',
  welcomeTitle: 'Titre',
  welcomeText: 'Paragraphe',
  formTitle: 'Titre du formulaire',
  formSubtitle: 'Sous-titre',
  footnote: 'Note sous le bouton',
  patientLink: 'Texte du lien',
};

export const AREA_NAMES: Record<string, string> = {
  page: 'Page publique',
  left: 'Colonne de gauche',
  right: 'Carte de connexion',
  fixed: 'Marque et titre',
  side: 'Menu latéral',
  main: 'Haut de chaque page',
};

export const NAV_LABELS: Record<InterfaceScreen, Record<string, string>> = {
  client: {},
  login: {},
  doctor: {
    dashboard: 'Home',
    clients: 'Clients',
    appointments: 'Rendez-vous',
    treatments: 'Traitements',
    payments: 'Payments',
    expenses: 'Expenses',
    messages: 'Messages',
    materials: 'Materials',
  },
  secretaire: {
    home: 'Home',
    clients: 'Clients',
    appointments: 'Rendez-vous',
    'online-requests': 'Demandes en ligne',
    payments: 'Payments',
    expenses: 'Expenses',
    messages: 'Messages',
    materials: 'Materials',
    dashboard: 'Insights',
  },
};

export const STAT_LABELS: Record<string, string> = {
  'today-visits': "Today's visits",
  'next-7-days': 'Next 7 days',
  'active-treatments': 'Active treatments',
  'assigned-clients': 'Assigned clients',
  'unread-messages': 'Unread messages',
  'pending-expenses': 'Pending expenses',
};

/** Accents offered as swatches; each keeps white text readable (contrast of at least 3:1). */
export const ACCENT_SWATCHES: { hex: string; label: string }[] = [
  { hex: '#1689E8', label: 'Bleu' },
  { hex: '#0F766E', label: 'Vert d’eau' },
  { hex: '#4F46E5', label: 'Indigo' },
  { hex: '#9333EA', label: 'Violet' },
  { hex: '#BE185D', label: 'Framboise' },
  { hex: '#B45309', label: 'Ambre' },
  { hex: '#334155', label: 'Ardoise' },
];

export function defaultInterface(): InterfaceLayout {
  return { login: defaultLayout('login'), doctor: defaultLayout('doctor'), secretaire: defaultLayout('secretaire'), client: defaultLayout('client') };
}

export function areaOf(screen: InterfaceScreen, blockId: string): string {
  return INTERFACE_DEFAULTS[screen].blocks.find((block) => block.id === blockId)?.area ?? '';
}

/** The blocks of one area, in layout order. */
export function areaBlocks(screen: InterfaceScreen, layout: ScreenLayout, area: string) {
  return layout.blocks.filter((block) => areaOf(screen, block.id) === area);
}

/**
 * Moves a block to another place among the blocks of its own area (blocks of different areas never
 * trade places). Returns the layout unchanged when the move is not possible.
 */
export function moveBlock(screen: InterfaceScreen, layout: ScreenLayout, id: string, toIndex: number): ScreenLayout {
  const area = areaOf(screen, id);
  const siblings = areaBlocks(screen, layout, area);
  const from = siblings.findIndex((block) => block.id === id);
  if (from < 0 || toIndex < 0 || toIndex >= siblings.length || toIndex === from) return layout;
  const reordered = [...siblings];
  const [moved] = reordered.splice(from, 1);
  reordered.splice(toIndex, 0, moved);
  let next = 0;
  const blocks = layout.blocks.map((block) => (areaOf(screen, block.id) === area ? reordered[next++] : block));
  return { ...layout, blocks };
}

export function setBlockVisible(layout: ScreenLayout, id: string, visible: boolean): ScreenLayout {
  return { ...layout, blocks: layout.blocks.map((block) => (block.id === id ? { ...block, visible } : block)) };
}

export function moveItem(items: ItemState[], id: string, toIndex: number): ItemState[] {
  const from = items.findIndex((item) => item.id === id);
  if (from < 0 || toIndex < 0 || toIndex >= items.length || toIndex === from) return items;
  const reordered = [...items];
  const [moved] = reordered.splice(from, 1);
  reordered.splice(toIndex, 0, moved);
  return reordered;
}

/** Shows or hides a menu entry or an indicator. */
export function setItemVisible(items: ItemState[], id: string, visible: boolean): ItemState[] {
  return items.map((item) => (item.id === id ? { ...item, visible } : item));
}

/** Stores the manager's wording; a blank text (or the app's own wording) goes back to the default. */
export function setText(layout: ScreenLayout, key: string, value: string, defaultText: string): ScreenLayout {
  const texts = { ...layout.texts };
  if (!value.trim() || value === defaultText) delete texts[key];
  else texts[key] = value;
  return { ...layout, texts };
}

/** Screens whose draft differs from the given reference layout. */
export function changedScreens(draft: InterfaceLayout, reference: InterfaceLayout): InterfaceScreen[] {
  return (['login', 'doctor', 'secretaire', 'client'] as const).filter(
    (screen) => !sameLayout(draft[screen], reference[screen]),
  );
}

export function sameLayout(a: ScreenLayout, b: ScreenLayout): boolean {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

function canonical(layout: ScreenLayout) {
  return {
    blocks: layout.blocks,
    texts: Object.keys(layout.texts)
      .sort()
      .map((key) => [key, layout.texts[key]]),
    nav: layout.nav,
    stats: layout.stats,
    accent: layout.accent?.toUpperCase() ?? null,
    dividers: layout.dividers,
    photoId: layout.photoId ?? null,
    elements: Object.entries(layout.elements ?? {}).sort(([a], [b]) => a.localeCompare(b))
      .map(([id, element]) => [
        id, !!element.hidden, element.text ?? null, element.imageId ?? null,
        (['desktop', 'tablet', 'phone'] as const).map((device) => {
          const position = element.positions?.[device];
          return position ? [position.x, position.y, position.width, position.pageY ?? null] : null;
        }),
      ]),
  };
}
