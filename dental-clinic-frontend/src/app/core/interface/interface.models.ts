/**
 * Layouts made in the manager's interface studio. The backend registry
 * (dental_clinic_backend/.../service/InterfaceRegistry.java) decides what may be edited; the
 * defaults below mirror it so the app looks the same before anything is published. Keep both in sync.
 */
export type InterfaceScreen = 'login' | 'doctor' | 'secretaire';

export interface BlockState {
  id: string;
  visible: boolean;
}

export interface ItemState {
  id: string;
  visible: boolean;
}

/** One screen. `texts` only holds overridden wording; a null accent means the cabinet colour. */
export interface ScreenLayout {
  blocks: BlockState[];
  texts: Record<string, string>;
  nav: ItemState[];
  stats: ItemState[];
  accent: string | null;
  dividers: boolean;
  photoId: number | null;
}

export interface PublishedInterface {
  version: number | null;
  screen: InterfaceScreen;
  layout: ScreenLayout;
}

export interface LoginInterface {
  cabinetId: number;
  cabinetName: string;
  primaryColor: string;
  version: number | null;
  layout: ScreenLayout;
  hasPhoto: boolean;
}

interface ScreenDefaults {
  blocks: { id: string; area: string; defaultVisible: boolean }[];
  nav: string[];
  stats: string[];
}

export const INTERFACE_DEFAULTS: Record<InterfaceScreen, ScreenDefaults> = {
  login: {
    blocks: [
      { id: 'brand', area: 'left', defaultVisible: true },
      { id: 'photo', area: 'left', defaultVisible: true },
      { id: 'welcome', area: 'left', defaultVisible: true },
      { id: 'form', area: 'right', defaultVisible: true },
      { id: 'patient', area: 'right', defaultVisible: true },
    ],
    nav: [],
    stats: [],
  },
  doctor: {
    blocks: [
      { id: 'brand', area: 'fixed', defaultVisible: true },
      { id: 'header', area: 'fixed', defaultVisible: true },
      { id: 'brief', area: 'side', defaultVisible: true },
      { id: 'nav', area: 'side', defaultVisible: true },
      { id: 'owner', area: 'side', defaultVisible: true },
      { id: 'banner', area: 'main', defaultVisible: false },
      { id: 'stats', area: 'main', defaultVisible: true },
    ],
    nav: ['dashboard', 'clients', 'appointments', 'treatments', 'payments', 'expenses', 'messages', 'materials'],
    stats: ['today-visits', 'next-7-days', 'active-treatments', 'assigned-clients', 'unread-messages', 'pending-expenses'],
  },
  secretaire: {
    blocks: [
      { id: 'brand', area: 'fixed', defaultVisible: true },
      { id: 'header', area: 'fixed', defaultVisible: true },
      { id: 'brief', area: 'side', defaultVisible: true },
      { id: 'nav', area: 'side', defaultVisible: true },
      { id: 'workspace', area: 'side', defaultVisible: true },
      { id: 'banner', area: 'main', defaultVisible: false },
    ],
    nav: ['home', 'clients', 'appointments', 'online-requests', 'payments', 'expenses', 'messages', 'materials', 'dashboard'],
    stats: [],
  },
};

export function defaultLayout(screen: InterfaceScreen): ScreenLayout {
  const defaults = INTERFACE_DEFAULTS[screen];
  return {
    blocks: defaults.blocks.map((block) => ({ id: block.id, visible: block.defaultVisible })),
    texts: {},
    nav: defaults.nav.map((id) => ({ id, visible: true })),
    stats: defaults.stats.map((id) => ({ id, visible: true })),
    accent: null,
    dividers: false,
    photoId: null,
  };
}

/** Ids of the visible blocks of one area, in display order. */
export function visibleBlocks(screen: InterfaceScreen, layout: ScreenLayout, area: string): string[] {
  const areaOf = new Map(INTERFACE_DEFAULTS[screen].blocks.map((block) => [block.id, block.area]));
  return layout.blocks.filter((block) => block.visible && areaOf.get(block.id) === area).map((block) => block.id);
}

export function isBlockVisible(layout: ScreenLayout, id: string): boolean {
  return layout.blocks.some((block) => block.id === id && block.visible);
}

/**
 * Puts items in the layout's order and drops the hidden ones. Items the layout does not mention
 * (added to the app after the layout was saved) keep their place at the end.
 */
export function arrangeItems<T extends { id: string }>(items: T[], states: ItemState[] | null | undefined): T[] {
  if (!states?.length) return items;
  const byId = new Map(items.map((item) => [item.id, item]));
  const arranged: T[] = [];
  for (const state of states) {
    const item = byId.get(state.id);
    if (!item) continue;
    byId.delete(state.id);
    if (state.visible) arranged.push(item);
  }
  return [...arranged, ...byId.values()];
}

/** The three screens of a cabinet, as the manager's draft and the live version hold them. */
export interface InterfaceLayout {
  login: ScreenLayout;
  doctor: ScreenLayout;
  secretaire: ScreenLayout;
}

export const INTERFACE_SCREENS: InterfaceScreen[] = ['login', 'doctor', 'secretaire'];

/** The app's own wording for each editable text. A layout only stores the texts the manager changed. */
export const DEFAULT_TEXTS: Record<InterfaceScreen, Record<string, string>> = {
  login: {
    brandName: 'Sereno Dental Suite',
    photoAlt: 'Dental clinic',
    welcomeTitle: 'Dental clinic staff',
    welcomeText: 'Proprietaire du cabinet dentaire et responsable du suivi clinique.',
    formTitle: 'Dentist Management System',
    formSubtitle: 'Secure access for authorized dental staff.',
    footnote: 'Access restricted to verified clinic personnel.',
    patientLink: "Vous êtes patient ? Accédez à l'espace client",
  },
  doctor: {
    brandName: 'DentaCare Pro',
    brandTagline: 'Doctor command center',
    title: 'Clinical command center',
    briefEyebrow: "Today's clinical brief",
    ownerEyebrow: 'Owner',
    banner: '',
  },
  secretaire: {
    brandName: 'DentaCare Pro',
    brandTagline: 'Enterprise dental suite',
    title: 'DentaCare Pro',
    briefEyebrow: 'Morning brief',
    workspaceEyebrow: 'Workspace',
    banner: '',
  },
};

/** The text shown for a key: the manager's wording, else the app's. */
export function layoutText(screen: InterfaceScreen, layout: ScreenLayout, key: string): string {
  return layout.texts[key] ?? DEFAULT_TEXTS[screen][key] ?? '';
}

/** WCAG contrast ratio between a #RRGGBB colour and white (same formula as InterfaceLayouts.java). */
export function contrastWithWhite(hex: string): number {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) return 0;
  const channel = (index: number) => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return 1.05 / (luminance + 0.05);
}

/** The backend refuses an accent under this ratio: white text on it would be hard to read. */
export const MIN_ACCENT_CONTRAST = 3;
