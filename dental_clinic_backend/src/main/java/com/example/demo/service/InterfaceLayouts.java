package com.example.demo.service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.function.LongPredicate;
import java.util.regex.Pattern;

import com.example.demo.dto.InterfaceDto.BlockState;
import com.example.demo.dto.InterfaceDto.ElementLayout;
import com.example.demo.dto.InterfaceDto.ElementPosition;
import com.example.demo.dto.InterfaceDto.ItemState;
import com.example.demo.dto.InterfaceDto.Layout;
import com.example.demo.dto.InterfaceDto.ScreenLayout;
import com.example.demo.service.InterfaceRegistry.Block;
import com.example.demo.service.InterfaceRegistry.Screen;
import com.example.demo.service.InterfaceRegistry.ScreenDef;
import com.example.demo.service.InterfaceRegistry.Text;

/**
 * Rules of a studio layout, with no database access. {@link #normalize} checks what a manager sends
 * and refuses anything outside the registry; {@link #repair} reads a stored layout leniently so that
 * layouts saved before a registry change keep working.
 */
public final class InterfaceLayouts {
    /**
     * White text sits on the accent colour (buttons, active menu entry). 3:1 refuses clearly unreadable
     * colours (yellow, pale grey) while keeping the app's own default blue #1689E8 (about 3.6:1), which
     * does not reach the 4.5:1 WCAG AA level for normal text.
     */
    public static final double MIN_ACCENT_CONTRAST = 3.0;
    private static final Pattern HEX = Pattern.compile("#[0-9A-Fa-f]{6}");
    private static final Pattern ELEMENT_ID = Pattern.compile("[a-z][a-z0-9-]{0,63}");
    private static final Set<String> DEVICES = Set.of("desktop", "tablet", "phone");

    private InterfaceLayouts() {}

    // ------------------------------------------------------------------ defaults

    public static ScreenLayout defaults(Screen screen) {
        ScreenDef def = InterfaceRegistry.of(screen);
        return new ScreenLayout(
                def.blocks().stream().map(block -> new BlockState(block.id(), block.defaultVisible())).toList(),
                new TreeMap<>(),
                def.nav().stream().map(id -> new ItemState(id, true)).toList(),
                def.stats().stream().map(id -> new ItemState(id, true)).toList(),
                null, false, null);
    }

    public static Layout defaults() {
        return new Layout(defaults(Screen.LOGIN), defaults(Screen.DOCTOR), defaults(Screen.SECRETAIRE),
                defaults(Screen.CLIENT));
    }

    // ------------------------------------------------------------------ strict (what the manager sends)

    public static Layout normalize(Layout layout, LongPredicate photoBelongsToCabinet) {
        if (layout == null) return defaults();
        Layout result = layout;
        for (Screen screen : Screen.values()) {
            result = result.with(screen, normalize(screen, layout.get(screen), photoBelongsToCabinet));
        }
        return result;
    }

    public static ScreenLayout normalize(Screen screen, ScreenLayout layout, LongPredicate photoBelongsToCabinet) {
        if (layout == null) return defaults(screen);
        ScreenDef def = InterfaceRegistry.of(screen);
        String where = screen.key();

        List<BlockState> blocks = layout.blocks() == null ? defaults(screen).blocks() : layout.blocks();
        requirePermutation(where + " blocks", blocks.stream().map(BlockState::id).toList(),
                def.blocks().stream().map(Block::id).toList());
        for (BlockState block : blocks) {
            if (!block.visible() && def.block(block.id()).map(Block::locked).orElse(false)) {
                throw new IllegalArgumentException("The " + block.id() + " block of the " + where
                        + " screen cannot be hidden.");
            }
        }

        List<ItemState> nav = layout.nav() == null ? defaults(screen).nav() : layout.nav();
        requirePermutation(where + " menu", nav.stream().map(ItemState::id).toList(), def.nav());

        List<ItemState> stats = layout.stats() == null ? defaults(screen).stats() : layout.stats();
        requirePermutation(where + " indicators", stats.stream().map(ItemState::id).toList(), def.stats());

        Map<String, String> texts = new TreeMap<>();
        if (layout.texts() != null) {
            for (Map.Entry<String, String> entry : layout.texts().entrySet()) {
                Text text = def.text(entry.getKey()).orElseThrow(() -> new IllegalArgumentException(
                        "Unknown text " + entry.getKey() + " on the " + where + " screen."));
                String value = cleanText(entry.getValue(), text, where);
                if (value != null) texts.put(text.key(), value);
            }
        }

        String accent = normalizeAccent(layout.accent());

        Long photoId = layout.photoId();
        if (photoId != null) {
            if (!def.hasPhoto()) throw new IllegalArgumentException("The " + where + " screen has no photo.");
            if (!photoBelongsToCabinet.test(photoId)) throw new IllegalArgumentException("Unknown photo: " + photoId);
        }

        return new ScreenLayout(List.copyOf(blocks), texts, List.copyOf(nav), List.copyOf(stats), accent,
                layout.dividers(), photoId, elements(screen, layout.elements(), photoBelongsToCabinet));
    }

    /** Null when blank (the default wording applies); refuses control characters and overlong text. */
    static String cleanText(String raw, Text text, String where) {
        if (raw == null) return null;
        String value = raw.replace("\r\n", "\n").replace('\r', '\n').strip();
        if (value.isEmpty()) return null;
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c == '\n' && !text.multiline()) {
                throw new IllegalArgumentException("The text " + text.key() + " on the " + where
                        + " screen must fit on one line.");
            }
            if (c != '\n' && (Character.isISOControl(c) || c == ' ' || c == ' ')) {
                throw new IllegalArgumentException("The text " + text.key() + " contains a character that is not allowed.");
            }
        }
        if (value.codePointCount(0, value.length()) > text.maxLength()) {
            throw new IllegalArgumentException("The text " + text.key() + " on the " + where + " screen is limited to "
                    + text.maxLength() + " characters.");
        }
        return value;
    }

    static String normalizeAccent(String accent) {
        if (accent == null || accent.isBlank()) return null;
        String value = accent.strip();
        if (!HEX.matcher(value).matches()) throw new IllegalArgumentException("Colour must look like #1689E8.");
        value = value.toUpperCase();
        if (contrastWithWhite(value) < MIN_ACCENT_CONTRAST) {
            throw new IllegalArgumentException("This colour is too light: white text on it would be hard to read.");
        }
        return value;
    }

    private static void requirePermutation(String what, List<String> given, List<String> expected) {
        Set<String> seen = new HashSet<>();
        for (String id : given) {
            if (id == null || !expected.contains(id)) throw new IllegalArgumentException("Unknown entry in the " + what + ": " + id);
            if (!seen.add(id)) throw new IllegalArgumentException("Duplicate entry in the " + what + ": " + id);
        }
        if (seen.size() != expected.size()) {
            throw new IllegalArgumentException("The " + what + " must list every entry exactly once.");
        }
    }

    // ------------------------------------------------------------------ lenient (stored layouts)

    public static Layout repair(Layout layout) {
        if (layout == null) return defaults();
        Layout result = layout;
        for (Screen screen : Screen.values()) result = result.with(screen, repair(screen, layout.get(screen)));
        return result;
    }

    /** Keeps what still fits the registry: unknown entries are dropped, new ones appended with their default. */
    public static ScreenLayout repair(Screen screen, ScreenLayout layout) {
        if (layout == null) return defaults(screen);
        ScreenDef def = InterfaceRegistry.of(screen);

        List<BlockState> blocks = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        if (layout.blocks() != null) {
            for (BlockState block : layout.blocks()) {
                def.block(block.id()).filter(known -> seen.add(known.id()))
                        .ifPresent(known -> blocks.add(new BlockState(known.id(), known.locked() || block.visible())));
            }
        }
        for (Block block : def.blocks()) {
            if (seen.add(block.id())) blocks.add(new BlockState(block.id(), block.defaultVisible()));
        }

        List<ItemState> nav = repairItems(layout.nav(), def.nav());

        Map<String, String> texts = new TreeMap<>();
        if (layout.texts() != null) {
            layout.texts().forEach((key, raw) -> def.text(key).ifPresent(text -> {
                try {
                    String value = cleanText(raw, text, screen.key());
                    if (value != null) texts.put(key, value);
                } catch (IllegalArgumentException ignored) {
                    // The default wording is shown instead of a text that no longer fits.
                }
            }));
        }

        String accent;
        try {
            accent = normalizeAccent(layout.accent());
        } catch (IllegalArgumentException ignored) {
            accent = null;
        }

        return new ScreenLayout(List.copyOf(blocks), texts, nav, repairItems(layout.stats(), def.stats()), accent,
                layout.dividers(), def.hasPhoto() ? layout.photoId() : null, elements(screen, layout.elements(), null));
    }

    private static Map<String, ElementLayout> elements(Screen screen, Map<String, ElementLayout> input,
            LongPredicate photoBelongsToCabinet) {
        if (screen == Screen.LOGIN || input == null) return Map.of();
        Map<String, ElementLayout> result = new TreeMap<>();
        for (var entry : input.entrySet()) {
            try {
                String id = entry.getKey();
                if (id == null || !ELEMENT_ID.matcher(id).matches() || result.size() >= 256 || entry.getValue() == null) {
                    throw new IllegalArgumentException("Invalid workspace element.");
                }
                ElementLayout element = entry.getValue();
                String text = cleanText(element.text(), new Text(id, 160, false), screen.key());
                Map<String, ElementPosition> positions = new TreeMap<>();
                if (element.positions() != null) {
                    element.positions().forEach((device, position) -> {
                        if (device == null || !DEVICES.contains(device) || position == null || !within(position.x(), 0, 100)
                                || !within(position.y(), 0, 100) || !within(position.width(), 1, 4096)
                                || (position.pageY() != null && (screen != Screen.CLIENT || !within(position.pageY(), 0, 100000)))) {
                            throw new IllegalArgumentException("Invalid workspace element position.");
                        }
                        positions.put(device, position);
                    });
                }
                Long imageId = element.imageId();
                if (imageId != null && (screen != Screen.CLIENT || imageId <= 0
                        || (photoBelongsToCabinet != null && !photoBelongsToCabinet.test(imageId)))) {
                    throw new IllegalArgumentException("Unknown image for this cabinet.");
                }
                if (element.hidden() || text != null || !positions.isEmpty() || imageId != null) {
                    result.put(id, new ElementLayout(element.hidden(), text, positions, imageId));
                }
            } catch (IllegalArgumentException error) {
                if (photoBelongsToCabinet != null) throw error;
            }
        }
        return result;
    }

    private static boolean within(double value, double minimum, double maximum) {
        return value >= minimum && value <= maximum;
    }

    private static List<ItemState> repairItems(List<ItemState> stored, List<String> known) {
        List<ItemState> items = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        if (stored != null) {
            for (ItemState item : stored) {
                if (item.id() != null && known.contains(item.id()) && seen.add(item.id())) items.add(item);
            }
        }
        for (String id : known) {
            if (seen.add(id)) items.add(new ItemState(id, true));
        }
        return List.copyOf(items);
    }

    // ------------------------------------------------------------------ publishing

    /** Screens whose draft differs from the live layout (both already repaired or normalized). */
    public static List<Screen> changedScreens(Layout live, Layout draft) {
        List<Screen> changed = new ArrayList<>();
        for (Screen screen : Screen.values()) {
            if (!live.get(screen).equals(draft.get(screen))) changed.add(screen);
        }
        return changed;
    }

    /** The live layout with the given screens taken from the draft. */
    public static Layout merge(Layout live, Layout draft, Collection<Screen> screens) {
        Layout result = live;
        for (Screen screen : screens) result = result.with(screen, draft.get(screen));
        return result;
    }

    // ------------------------------------------------------------------ colour

    /** WCAG contrast ratio between a #RRGGBB colour and white. */
    public static double contrastWithWhite(String hex) {
        double r = channel(Integer.parseInt(hex.substring(1, 3), 16));
        double g = channel(Integer.parseInt(hex.substring(3, 5), 16));
        double b = channel(Integer.parseInt(hex.substring(5, 7), 16));
        double luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        return 1.05 / (luminance + 0.05);
    }

    private static double channel(int value) {
        double c = value / 255.0;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
}
