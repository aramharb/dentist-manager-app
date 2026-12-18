import { AppLanguageService } from '../../core/i18n/app-language.service';
import { STUDIO_ELEMENT_TEXT_LIMIT } from '../../core/interface/interface.models';

interface Session {
  span: HTMLSpanElement;
  node: Text;
  rendered: string;
  source: string;
  key: string;
}

export const PAGE_TEXT_STYLE =
  '[data-studio-part="page-content"] :is(h1,h2,h3,h4,p,span,label,button,a,th,td,li,small,strong,em):hover{outline:1px dashed rgba(101,84,192,.55);outline-offset:2px;cursor:text}' +
  '.studio-page-text{outline:2px solid #6554c0 !important;outline-offset:2px;border-radius:3px;background:#6554c014;cursor:text;user-select:text;white-space:pre-wrap}';

/**
 * Rewriting any text of a workspace page inside the studio preview. A text is known by its
 * original wording (see {@link AppLanguageService.textKey}), so the new wording replaces it on
 * every page of this cabinet's workspace, in every language.
 */
export class PageTextEditing {
  private session: Session | null = null;

  constructor(
    private readonly document: Document,
    private readonly language: AppLanguageService,
    private readonly save: (key: string, text: string) => void,
  ) {}

  /** Starts editing the text under the pointer; true when the click was used for that. */
  start(target: Element, x: number, y: number): boolean {
    if (this.session?.span.contains(target)) return true;
    this.finish(true);
    if (!target.closest('[data-studio-part="page-content"]')) return false;
    const owner = target.closest('[data-studio-part]');
    if (owner && owner.getAttribute('data-studio-part') !== 'page-content') return false;
    if (target.closest('[data-studio-text], [data-studio-inline], input, textarea, select, svg')) return false;

    const node = this.textAt(target, x, y);
    if (!node?.nodeValue?.trim()) return false;
    const source = this.language.sourceText(node).trim();
    if (!source) return false;

    const span = this.document.createElement('span');
    span.className = 'studio-page-text';
    // The translator leaves an element being typed in alone.
    span.setAttribute('contenteditable', 'true');
    span.setAttribute('spellcheck', 'false');
    node.before(span);
    span.appendChild(node);
    this.session = { span, node, rendered: node.nodeValue, source, key: AppLanguageService.textKey(source) };
    span.addEventListener('keydown', this.onKey);
    span.addEventListener('blur', this.onBlur);
    span.focus();
    const range = this.document.createRange();
    range.selectNodeContents(span);
    const selection = this.document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return true;
  }

  finish(save: boolean): void {
    const session = this.session;
    if (!session) return;
    this.session = null;
    const { span, node, rendered, source, key } = session;
    span.removeEventListener('keydown', this.onKey);
    span.removeEventListener('blur', this.onBlur);
    const typed = (span.textContent ?? '').replace(/\s+/g, ' ').trim();
    // Put the page's own text node back as Angular and the translator left it.
    node.nodeValue = rendered;
    span.replaceWith(node);
    if (!save || typed === rendered.trim()) return;
    // Typing the original wording back (or nothing) returns to the app's own text.
    this.save(key, typed === source ? '' : [...typed].slice(0, STUDIO_ELEMENT_TEXT_LIMIT).join(''));
  }

  destroy(): void {
    this.finish(false);
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    event.stopPropagation();
    if (event.key === 'Enter') {
      event.preventDefault();
      this.finish(true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.finish(false);
    }
  };

  private readonly onBlur = (): void => this.finish(true);

  private textAt(target: Element, x: number, y: number): Text | null {
    const doc = this.document as Document & {
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node } | null;
    };
    const hit = doc.caretPositionFromPoint?.(x, y)?.offsetNode ?? doc.caretRangeFromPoint?.(x, y)?.startContainer;
    if (hit instanceof Text && target.contains(hit) && hit.nodeValue?.trim()) return hit;
    return Array.from(target.childNodes).find((child): child is Text => child instanceof Text && !!child.nodeValue?.trim()) ?? null;
  }
}
