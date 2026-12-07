import { contrastWithWhite, defaultLayout, layoutText, visibleBlocks } from '../../core/interface/interface.models';
import {
  ACCENT_SWATCHES,
  BLOCK_INFO,
  changedScreens,
  defaultInterface,
  moveBlock,
  moveItem,
  sameLayout,
  setBlockVisible,
  setItemVisible,
  setText,
} from './studio-edits';

describe('studio edits', () => {
  it('moves a block only among the blocks of its own area', () => {
    const layout = defaultLayout('doctor');
    const moved = moveBlock('doctor', layout, 'owner', 0);
    expect(visibleBlocks('doctor', moved, 'side')).toEqual(['owner', 'brief', 'nav']);
    // Blocks of the other areas keep their places.
    expect(moved.blocks.map((block) => block.id).filter((id) => !['brief', 'nav', 'owner'].includes(id))).toEqual([
      'brand',
      'header',
      'banner',
      'stats',
    ]);
    expect(moved.blocks.slice(2, 5).map((block) => block.id)).toEqual(['owner', 'brief', 'nav']);
  });

  it('leaves the layout unchanged for an impossible move', () => {
    const layout = defaultLayout('login');
    expect(moveBlock('login', layout, 'brand', 5)).toBe(layout);
    expect(moveBlock('login', layout, 'brand', 0)).toBe(layout);
    expect(moveBlock('login', layout, 'unknown', 1)).toBe(layout);
  });

  it('shows and hides blocks', () => {
    const shown = setBlockVisible(defaultLayout('doctor'), 'banner', true);
    expect(visibleBlocks('doctor', shown, 'main')).toEqual(['banner', 'stats']);
  });

  it('reorders items and keeps one menu entry visible', () => {
    const nav = [
      { id: 'a', visible: true },
      { id: 'b', visible: false },
    ];
    expect(moveItem(nav, 'b', 0).map((item) => item.id)).toEqual(['b', 'a']);
    expect(setItemVisible(nav, 'a', false, true)).toBe(nav);
    expect(setItemVisible(nav, 'a', false, false)[0].visible).toBeFalse();
  });

  it('stores only wording that differs from the default', () => {
    const layout = defaultLayout('doctor');
    const custom = setText(layout, 'title', 'Cabinet Merabet', 'Clinical command center');
    expect(custom.texts).toEqual({ title: 'Cabinet Merabet' });
    expect(layoutText('doctor', custom, 'title')).toBe('Cabinet Merabet');
    expect(setText(custom, 'title', '   ', 'Clinical command center').texts).toEqual({});
    expect(setText(custom, 'title', 'Clinical command center', 'Clinical command center').texts).toEqual({});
    expect(layoutText('doctor', layout, 'title')).toBe('Clinical command center');
  });

  it('finds the screens whose draft differs, ignoring text order and accent case', () => {
    const reference = defaultInterface();
    const draft = { ...reference, doctor: { ...reference.doctor, accent: '#0f766e' } };
    expect(changedScreens(draft, reference)).toEqual(['doctor']);
    expect(sameLayout({ ...reference.doctor, accent: '#0F766E' }, draft.doctor)).toBeTrue();
    const a = { ...reference.login, texts: { brandName: 'A', footnote: 'B' } };
    const b = { ...reference.login, texts: { footnote: 'B', brandName: 'A' } };
    expect(sameLayout(a, b)).toBeTrue();
  });

  it('only offers accents that keep white text readable', () => {
    for (const swatch of ACCENT_SWATCHES) expect(contrastWithWhite(swatch.hex)).toBeGreaterThanOrEqual(3);
    expect(contrastWithWhite('#FFFFFF')).toBeCloseTo(1, 5);
  });

  it('names every block of every screen', () => {
    for (const screen of ['login', 'doctor', 'secretaire'] as const) {
      for (const block of defaultLayout(screen).blocks) expect(BLOCK_INFO[screen][block.id]).toBeDefined();
    }
  });
});
