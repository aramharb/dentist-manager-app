import { defaultLayout } from '../../core/interface/interface.models';
import { StudioPreviewMessage, StudioPreviewState } from '../../core/interface/studio-preview.service';
import { StudioPreviewEditing } from './studio-preview-editing';

describe('StudioPreviewEditing', () => {
  let root: HTMLElement;
  let editing: StudioPreviewEditing;
  let sent: StudioPreviewMessage[];

  const state: StudioPreviewState = {
    type: 'studio:state',
    screen: 'login',
    layout: defaultLayout('login'),
    photoUrl: null,
    selected: null,
    movable: ['brand', 'welcome'],
    limits: { welcomeTitle: 10 },
  };

  beforeEach(() => {
    root = document.createElement('div');
    root.innerHTML =
      '<div data-studio-block="brand" style="height:40px">Brand</div>' +
      '<div data-studio-block="welcome" style="height:40px"><h2 data-studio-text="welcomeTitle">Welcome</h2></div>';
    document.body.appendChild(root);
    sent = [];
    editing = new StudioPreviewEditing(document, (message) => sent.push(message));
    editing.update(state);
  });

  afterEach(() => {
    editing.destroy();
    root.remove();
  });

  const title = () => root.querySelector('h2')!;
  const press = (key: string) => title().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

  it('sends the rewritten text and puts the original node back for Angular', () => {
    const node = title().firstChild!;
    editing.click(title());
    expect(title().getAttribute('contenteditable')).toBe('plaintext-only');

    title().textContent = 'Bonjour';
    press('Enter');

    expect(sent).toEqual([{ type: 'studio:text', screen: 'login', key: 'welcomeTitle', value: 'Bonjour' }]);
    expect(title().firstChild).toBe(node);
    expect(node.nodeValue).toBe('Welcome');
    expect(title().hasAttribute('contenteditable')).toBeFalse();
    expect(title().hasAttribute('data-no-translate')).toBeFalse();
  });

  it('sends nothing when editing is cancelled or the text did not change', () => {
    editing.click(title());
    title().textContent = 'Other';
    press('Escape');
    editing.click(title());
    press('Enter');

    expect(sent).toEqual([]);
    expect(title().textContent).toBe('Welcome');
  });

  it('keeps a text within its allowed length', () => {
    editing.click(title());
    title().textContent = 'A much too long title';
    title().dispatchEvent(new Event('input'));

    expect(title().textContent).toBe('A much too');
  });

  it('moves a block dragged by its handle onto another one', () => {
    const [brand, welcome] = Array.from(root.children);
    brand.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    const handle = document.querySelector<HTMLElement>('.studio-handle.block')!;
    expect(handle.hidden).toBeFalse();

    spyOn(document, 'elementsFromPoint').and.returnValue([welcome]);
    spyOn(handle, 'setPointerCapture');
    handle.dispatchEvent(new PointerEvent('pointerdown', { button: 0 }));
    handle.dispatchEvent(new PointerEvent('pointermove'));
    handle.dispatchEvent(new PointerEvent('pointerup'));

    expect(sent).toEqual([{ type: 'studio:move', screen: 'login', list: 'blocks', id: 'brand', targetId: 'welcome' }]);
  });
});
