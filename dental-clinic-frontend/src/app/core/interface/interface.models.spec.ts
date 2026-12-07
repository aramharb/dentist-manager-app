import { arrangeItems, defaultLayout, isBlockVisible, visibleBlocks } from './interface.models';

describe('interface layout helpers', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('keeps the app order when nothing was arranged', () => {
    expect(arrangeItems(items, [])).toEqual(items);
    expect(arrangeItems(items, null)).toEqual(items);
  });

  it('follows the layout order and drops hidden entries', () => {
    const arranged = arrangeItems(items, [
      { id: 'c', visible: true },
      { id: 'a', visible: false },
      { id: 'b', visible: true },
    ]);
    expect(arranged.map((item) => item.id)).toEqual(['c', 'b']);
  });

  it('keeps entries the layout does not know at the end, and ignores unknown ones', () => {
    const arranged = arrangeItems(items, [
      { id: 'b', visible: true },
      { id: 'retired', visible: true },
    ]);
    expect(arranged.map((item) => item.id)).toEqual(['b', 'a', 'c']);
  });

  it('defaults reproduce the current workspaces', () => {
    const doctor = defaultLayout('doctor');
    expect(visibleBlocks('doctor', doctor, 'side')).toEqual(['brief', 'nav', 'owner']);
    expect(visibleBlocks('doctor', doctor, 'main')).toEqual(['stats']);
    expect(isBlockVisible(doctor, 'banner')).toBeFalse();
    expect(doctor.nav.length).toBe(8);

    const secretary = defaultLayout('secretaire');
    expect(visibleBlocks('secretaire', secretary, 'side')).toEqual(['brief', 'nav', 'workspace']);
    expect(secretary.nav[0].id).toBe('home');

    expect(visibleBlocks('login', defaultLayout('login'), 'left')).toEqual(['brand', 'photo', 'welcome']);
  });

  it('lists blocks of one area in the layout order', () => {
    const layout = defaultLayout('doctor');
    layout.blocks = [
      { id: 'owner', visible: true },
      { id: 'stats', visible: true },
      { id: 'nav', visible: true },
      { id: 'brief', visible: false },
      { id: 'banner', visible: true },
      { id: 'brand', visible: true },
      { id: 'header', visible: true },
    ];
    expect(visibleBlocks('doctor', layout, 'side')).toEqual(['owner', 'nav']);
    expect(visibleBlocks('doctor', layout, 'main')).toEqual(['stats', 'banner']);
  });
});
