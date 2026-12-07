import { INTERFACE_DEFAULTS, InterfaceScreen } from '../../core/interface/interface.models';
import { StudioPreviewMessage, StudioPreviewState } from '../../core/interface/studio-preview.service';

/** A thing that can be dragged: a block, a menu entry or an indicator card. */
interface Movable {
  list: 'blocks' | 'nav' | 'stats';
  id: string;
  element: Element;
}

interface TextSession {
  element: HTMLElement;
  key: string;
  screen: InterfaceScreen;
  /** The element's own nodes, which Angular keeps updating; they are put back after editing. */
  nodes: ChildNode[];
  values: (string | null)[];
  before: string;
  addedNoTranslate: boolean;
}

export const PREVIEW_EDITING_STYLE =
  '[data-studio-text]{cursor:text !important}' +
  '[data-studio-text]:hover{text-decoration:underline dotted #1689e8;text-underline-offset:4px}' +
  '[data-studio-text][contenteditable]{outline:2px solid #1689e8 !important;outline-offset:2px;text-decoration:none;user-select:text}' +
  '.studio-handle{position:fixed;z-index:2147483647;display:grid;place-items:center;width:26px;height:26px;padding:0;border:2px solid #fff;border-radius:8px;background:#1689e8;color:#fff;font:700 14px/1 sans-serif;cursor:grab;touch-action:none;user-select:none;box-shadow:0 3px 10px rgba(15,40,70,.35)}' +
  '.studio-handle[hidden]{display:none}' +
  '.studio-handle.item{width:22px;height:22px;background:#334155;font-size:12px}' +
  '.studio-handle:active{cursor:grabbing}' +
  '[data-studio-drag]{opacity:.45}' +
  '[data-studio-drop]{outline:3px solid #f59e0b !important;outline-offset:3px}';

/**
 * Direct editing inside the studio's preview: click a text to rewrite it where it is, or drag the
 * handle of a block, menu entry or indicator onto another one to take its place. Nothing is changed
 * here: the result is sent to the studio, which updates the draft and sends it back.
 */
export class StudioPreviewEditing {
  private state: StudioPreviewState | null = null;
  private session: TextSession | null = null;
  private dragging: Movable | null = null;
  private target: Movable | null = null;
  private readonly hovered: { block: Movable | null; item: Movable | null } = { block: null, item: null };
  private readonly handles: { block: HTMLButtonElement; item: HTMLButtonElement };

  constructor(
    private readonly document: Document,
    private readonly post: (message: StudioPreviewMessage) => void,
  ) {
    this.handles = { block: this.createHandle('block'), item: this.createHandle('item') };
    document.addEventListener('pointerover', this.onHover, true);
    document.addEventListener('keydown', this.onKey, true);
    document.addEventListener('scroll', this.place, true);
  }

  destroy(): void {
    this.finishText(false);
    this.endDrag();
    this.document.removeEventListener('pointerover', this.onHover, true);
    this.document.removeEventListener('keydown', this.onKey, true);
    this.document.removeEventListener('scroll', this.place, true);
    this.handles.block.remove();
    this.handles.item.remove();
  }

  /** Takes the studio's latest state; the handles follow once the screen has been redrawn. */
  update(state: StudioPreviewState): void {
    this.state = state;
    requestAnimationFrame(this.place);
  }

  /** Starts rewriting the clicked text, if the click landed on an editable one. */
  click(target: Element): void {
    const element = target.closest<HTMLElement>('[data-studio-text]');
    if (element && this.session?.element !== element) this.startText(element);
  }

  // ------------------------------------------------------------------ text

  private startText(element: HTMLElement): void {
    this.finishText(true);
    const key = element.getAttribute('data-studio-text');
    if (!key || !this.state || !(key in this.state.limits)) return;
    const nodes = Array.from(element.childNodes);
    const addedNoTranslate = !element.hasAttribute('data-no-translate');
    // The app's translator must not rewrite what is being typed.
    if (addedNoTranslate) element.setAttribute('data-no-translate', '');
    this.session = {
      element,
      key,
      screen: this.state.screen,
      nodes,
      values: nodes.map((node) => node.nodeValue),
      before: (element.textContent ?? '').trim(),
      addedNoTranslate,
    };
    // Typing works on a copy so Angular's own text node is never edited or removed by the browser.
    element.replaceChildren(this.document.createTextNode(this.session.before));
    element.setAttribute('contenteditable', 'plaintext-only');
    element.addEventListener('input', this.limitLength);
    element.addEventListener('blur', this.commit);
    element.focus();
    this.document.getSelection()?.selectAllChildren(element);
    this.place();
  }

  private readonly commit = (): void => this.finishText(true);

  private readonly limitLength = (): void => {
    const session = this.session;
    if (!session) return;
    const characters = [...(session.element.textContent ?? '')];
    const max = this.state?.limits[session.key];
    if (!max || characters.length <= max) return;
    session.element.textContent = characters.slice(0, max).join('');
    const selection = this.document.getSelection();
    selection?.selectAllChildren(session.element);
    selection?.collapseToEnd();
  };

  private finishText(save: boolean): void {
    const session = this.session;
    if (!session) return;
    this.session = null;
    const { element } = session;
    element.removeEventListener('input', this.limitLength);
    element.removeEventListener('blur', this.commit);
    const value = (element.textContent ?? '').replace(/\s*\n\s*/g, ' ').trim();
    session.nodes.forEach((node, index) => (node.nodeValue = session.values[index]));
    element.replaceChildren(...session.nodes);
    element.removeAttribute('contenteditable');
    if (session.addedNoTranslate) element.removeAttribute('data-no-translate');
    element.blur();
    this.place();
    if (save && value !== session.before) {
      this.post({ type: 'studio:text', screen: session.screen, key: session.key, value });
    }
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (this.session) {
      if (event.key === 'Enter' || event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.finishText(event.key === 'Enter');
      }
      return;
    }
    if (event.key === 'Escape') return this.endDrag();
    const key = event.key.toLowerCase();
    if (!(event.ctrlKey || event.metaKey) || (key !== 'z' && key !== 'y')) return;
    event.preventDefault();
    this.post({ type: 'studio:history', redo: key === 'y' || event.shiftKey });
  };

  // ------------------------------------------------------------------ drag and drop

  private createHandle(kind: 'block' | 'item'): HTMLButtonElement {
    const handle = this.document.createElement('button');
    handle.type = 'button';
    handle.className = `studio-handle ${kind}`;
    handle.textContent = '⠿';
    handle.title = 'Glisser pour déplacer';
    handle.setAttribute('aria-label', 'Glisser pour déplacer');
    handle.setAttribute('data-no-translate', '');
    handle.hidden = true;
    handle.addEventListener('pointerdown', (event) => {
      const source = this.hovered[kind];
      if (!source || event.button !== 0) return;
      event.preventDefault();
      this.finishText(true);
      this.dragging = source;
      source.element.setAttribute('data-studio-drag', '');
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', (event) => {
      if (this.dragging) this.aim(this.document.elementsFromPoint(event.clientX, event.clientY));
    });
    handle.addEventListener('pointerup', () => this.drop());
    handle.addEventListener('pointercancel', () => this.endDrag());
    this.document.body.appendChild(handle);
    return handle;
  }

  /** Picks the drop target under the pointer: same list, and same area for blocks. */
  private aim(under: Element[]): void {
    const source = this.dragging;
    if (!source) return;
    let found: Movable | null = null;
    for (const element of under) {
      if (element.closest('.studio-handle')) continue;
      const candidate = source.list === 'blocks' ? this.blockAt(element) : this.itemAt(element);
      if (!candidate || candidate.list !== source.list || candidate.id === source.id) continue;
      if (source.list === 'blocks' && this.areaOf(candidate.id) !== this.areaOf(source.id)) continue;
      found = candidate;
      break;
    }
    this.target?.element.removeAttribute('data-studio-drop');
    this.target = found;
    found?.element.setAttribute('data-studio-drop', '');
  }

  private drop(): void {
    const source = this.dragging;
    const target = this.target;
    this.endDrag();
    if (!source || !target || !this.state) return;
    this.hovered.block = this.hovered.item = null;
    this.place();
    this.post({ type: 'studio:move', screen: this.state.screen, list: source.list, id: source.id, targetId: target.id });
  }

  private endDrag(): void {
    this.dragging?.element.removeAttribute('data-studio-drag');
    this.target?.element.removeAttribute('data-studio-drop');
    this.dragging = null;
    this.target = null;
  }

  private areaOf(blockId: string): string | undefined {
    const screen = this.state?.screen;
    return screen && INTERFACE_DEFAULTS[screen].blocks.find((block) => block.id === blockId)?.area;
  }

  private blockAt(element: Element): Movable | null {
    const block = element.closest('[data-studio-block]');
    const id = block?.getAttribute('data-studio-block');
    return block && id && this.state?.movable.includes(id) ? { list: 'blocks', id, element: block } : null;
  }

  private itemAt(element: Element): Movable | null {
    const item = element.closest('[data-studio-item]');
    const [list, id] = item?.getAttribute('data-studio-item')?.split(':') ?? [];
    return item && id && (list === 'nav' || list === 'stats') ? { list, id, element: item } : null;
  }

  private readonly onHover = (event: Event): void => {
    const element = event.target instanceof Element ? event.target : null;
    if (!element || this.dragging || element.closest('.studio-handle')) return;
    const block = this.blockAt(element);
    const item = this.itemAt(element);
    // Over empty space the last handles stay, so the pointer can travel to them.
    if (!block && !item) return;
    this.hovered.block = block;
    this.hovered.item = item;
    this.place();
  };

  private readonly place = (): void => {
    // Without a hovered block, the selected one keeps its handle.
    if (!this.hovered.block?.element.isConnected) {
      const selected = this.state?.selected;
      const element =
        selected && /^[a-z-]+$/.test(selected) ? this.document.querySelector(`[data-studio-block="${selected}"]`) : null;
      this.hovered.block = element ? this.blockAt(element) : null;
    }
    for (const kind of ['block', 'item'] as const) {
      const handle = this.handles[kind];
      const movable = this.hovered[kind];
      // A component's host element has no box of its own: measure what it draws.
      const box = movable?.element.tagName.startsWith('APP-') ? movable.element.firstElementChild : movable?.element;
      const rect = movable?.element.isConnected ? box?.getBoundingClientRect() : undefined;
      handle.hidden = !rect?.width || !!this.session;
      if (!rect || handle.hidden) continue;
      const view = this.document.documentElement;
      const left = kind === 'block' ? rect.left - 12 : rect.right - 26;
      const top = kind === 'block' ? rect.top - 12 : rect.top + (rect.height - 22) / 2;
      handle.style.left = `${Math.max(2, Math.min(left, view.clientWidth - 28))}px`;
      handle.style.top = `${Math.max(2, Math.min(top, view.clientHeight - 28))}px`;
    }
  };
}
