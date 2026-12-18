import { INTERFACE_DEFAULTS, InterfaceScreen, STUDIO_ELEMENT_TEXT_LIMIT } from '../../core/interface/interface.models';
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
  part: boolean;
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
  '.studio-handle.part{background:#6554c0;cursor:move}' +
  '.studio-part-ghost{position:fixed;pointer-events:none;z-index:2147483646;border:2px dashed #6554c0;border-radius:8px;background:#6554c022;box-sizing:border-box}' +
  '[data-studio-part-target]{outline:1px dashed #6554c0;outline-offset:2px}' +
  '[data-studio-inline]{cursor:text}' +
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
  private readonly partHandle: HTMLButtonElement;
  private part: HTMLElement | null = null;

  constructor(
    private readonly document: Document,
    private readonly post: (message: StudioPreviewMessage) => void,
  ) {
    this.handles = { block: this.createHandle('block'), item: this.createHandle('item') };
    this.partHandle = this.createPartHandle();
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
    this.partHandle.remove();
    this.part?.removeAttribute('data-studio-part-target');
  }

  /** Takes the studio's latest state; the handles follow once the screen has been redrawn. */
  update(state: StudioPreviewState): void {
    this.state = state;
    requestAnimationFrame(this.place);
  }

  /** Starts rewriting the clicked text, if the click landed on an editable one. */
  click(target: Element): void {
    const element = target.closest<HTMLElement>('[data-studio-text], [data-studio-inline]');
    if (element && this.session?.element !== element) this.startText(element);
  }

  openPart(target: Element): boolean {
    const part = this.partAt(target);
    if (!part) return false;
    this.finishText(true);
    this.post({
      type: 'studio:part-select',
      id: part.dataset['studioPart']!,
      label: part.dataset['studioPartLabel'] ?? '',
      value: part.getAttribute('data-studio-part-value'),
      image: part.hasAttribute('data-studio-image'),
    });
    return true;
  }

  // ------------------------------------------------------------------ text

  private startText(element: HTMLElement): void {
    this.finishText(true);
    const textKey = element.getAttribute('data-studio-text');
    const part = element.hasAttribute('data-studio-inline');
    const key = part ? element.dataset['studioPart'] : textKey;
    if (!key || !this.state || (!part && !(key in this.state.limits))) return;
    const nodes = Array.from(element.childNodes);
    const addedNoTranslate = !element.hasAttribute('data-no-translate');
    // The app's translator must not rewrite what is being typed.
    if (addedNoTranslate) element.setAttribute('data-no-translate', '');
    this.session = {
      element,
      key,
      part,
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
    const max = session.part ? STUDIO_ELEMENT_TEXT_LIMIT : this.state?.limits[session.key];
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
      if (session.part) this.post({ type: 'studio:part-change', screen: session.screen, id: session.key, text: value });
      else this.post({ type: 'studio:text', screen: session.screen, key: session.key, value });
    }
  }

  private partAt(target: Element): HTMLElement | null {
    return target.closest<HTMLElement>('[data-studio-part]');
  }

  private createPartHandle(): HTMLButtonElement {
    const handle = this.document.createElement('button');
    handle.type = 'button';
    handle.className = 'studio-handle part';
    handle.textContent = '✥';
    handle.title = 'Glisser librement · Cliquer pour modifier · Suppr pour retirer';
    handle.setAttribute('aria-label', handle.title);
    handle.hidden = true;
    const ghost = this.document.createElement('div');
    ghost.className = 'studio-part-ghost';
    let drag: { startX: number; startY: number; box: DOMRect; element: HTMLElement } | null = null;
    const location = (x: number, y: number, width: number, height: number) => {
      const view = this.document.documentElement;
      return {
        x: Math.min(Math.max(0, x), Math.max(0, view.clientWidth - Math.min(width, 32))),
        y: Math.min(Math.max(0, y), Math.max(0, view.clientHeight - Math.min(height, 32))),
      };
    };
    const move = (element: HTMLElement, x: number, y: number, box: DOMRect) => {
      const id = element.dataset['studioPart'];
      const device = this.state?.device;
      if (!id || !this.state || !device) return;
      const view = this.document.documentElement;
      const point = location(x, y, box.width, box.height);
      const pageY = this.state.screen === 'client' ? point.y + (this.document.defaultView?.scrollY ?? 0) : undefined;
      this.post({
        type: 'studio:part-move', screen: this.state.screen, device, id,
        position: { x: 100 * point.x / view.clientWidth, y: 100 * point.y / view.clientHeight, width: box.width, pageY },
      });
    };
    handle.addEventListener('pointerdown', (event) => {
      if (!this.part || event.button !== 0) return;
      event.preventDefault();
      this.finishText(true);
      drag = { startX: event.clientX, startY: event.clientY, box: this.part.getBoundingClientRect(), element: this.part };
      handle.setPointerCapture(event.pointerId);
      handle.focus({ preventScroll: true });
    });
    handle.addEventListener('pointermove', (event) => {
      if (!drag) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (Math.hypot(dx, dy) < 5 && !ghost.isConnected) return;
      const point = location(drag.box.left + dx, drag.box.top + dy, drag.box.width, drag.box.height);
      Object.assign(ghost.style, { left: `${point.x}px`, top: `${point.y}px`, width: `${drag.box.width}px`, height: `${drag.box.height}px` });
      if (!ghost.isConnected) this.document.body.appendChild(ghost);
    });
    handle.addEventListener('pointerup', (event) => {
      if (!drag) return;
      if (ghost.isConnected) move(drag.element, drag.box.left + event.clientX - drag.startX, drag.box.top + event.clientY - drag.startY, drag.box);
      else this.openPart(drag.element);
      ghost.remove();
      drag = null;
    });
    handle.addEventListener('lostpointercapture', () => { ghost.remove(); drag = null; });
    handle.addEventListener('keydown', (event) => {
      const part = this.part;
      const id = part?.dataset['studioPart'];
      if (!part || !id || !this.state) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.openPart(part);
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        this.post({ type: 'studio:part-change', screen: this.state.screen, id, hidden: true });
      } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
        event.preventDefault();
        const step = event.shiftKey ? 20 : 5;
        const box = part.getBoundingClientRect();
        move(part, box.left + (event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0),
          box.top + (event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0), box);
      }
    });
    this.document.body.appendChild(handle);
    return handle;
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
    handle.title = 'Glisser ou utiliser les flèches pour déplacer. Entrée ouvre les réglages.';
    handle.setAttribute('aria-label', handle.title);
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
    handle.addEventListener('keydown', (event) => {
      const source = this.hovered[kind];
      const state = this.state;
      if (!source || !state) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.post({ type: 'studio:select', block: source.list === 'blocks' ? source.id : source.list, settings: true });
        return;
      }
      const previous = event.key === 'ArrowUp' || event.key === 'ArrowLeft';
      if (!previous && event.key !== 'ArrowDown' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const list = state.layout[source.list].filter((entry) =>
        source.list !== 'blocks' || this.areaOf(entry.id) === this.areaOf(source.id),
      );
      const index = list.findIndex((entry) => entry.id === source.id);
      const target = list[index + (previous ? -1 : 1)];
      if (target) this.post({ type: 'studio:move', screen: state.screen, list: source.list, id: source.id, targetId: target.id });
    });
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
    const part = this.partAt(element);
    // Over empty space the last handles stay, so the pointer can travel to them.
    if (!block && !item && !part) return;
    this.part?.removeAttribute('data-studio-part-target');
    this.part = part;
    this.part?.setAttribute('data-studio-part-target', '');
    this.hovered.block = block;
    this.hovered.item = item;
    this.place();
  };

  private readonly place = (): void => {
    const view = this.document.documentElement;
    const partRect = this.part?.isConnected ? this.part.getBoundingClientRect() : null;
    if (this.partHandle) {
      this.partHandle.hidden = !partRect?.width || !partRect.height || !!this.session ||
        partRect.bottom <= 0 || partRect.right <= 0 || partRect.top >= view.clientHeight || partRect.left >= view.clientWidth;
      if (partRect && !this.partHandle.hidden) {
        const right = partRect.right + 2 <= view.clientWidth - 26;
        const left = partRect.left >= 28;
        const x = right ? partRect.right + 2 : left ? partRect.left - 27 : view.clientWidth - 28;
        const y = right || left ? partRect.top : partRect.top >= 28 ? partRect.top - 27 : partRect.bottom + 2;
        this.partHandle.style.left = `${Math.max(2, x)}px`;
        this.partHandle.style.top = `${Math.max(2, Math.min(y, view.clientHeight - 28))}px`;
      }
    }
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
      const left = kind === 'block' ? rect.left - 12 : rect.right - 26;
      const top = kind === 'block' ? rect.top - 12 : rect.top + (rect.height - 22) / 2;
      handle.style.left = `${Math.max(2, Math.min(left, view.clientWidth - 28))}px`;
      handle.style.top = `${Math.max(2, Math.min(top, view.clientHeight - 28))}px`;
    }
  };
}
