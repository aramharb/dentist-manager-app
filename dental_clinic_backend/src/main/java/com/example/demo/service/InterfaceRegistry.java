package com.example.demo.service;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

/**
 * Everything the interface studio lets a manager change, per screen. A layout can only name blocks,
 * texts, menu entries and indicators listed here; the wording of each text lives in the frontend,
 * which shows its own default when a layout has no override.
 *
 * <p>Adding an entry here is safe for layouts already saved: they are repaired on read (missing
 * entries are appended with their default visibility, unknown ones dropped).
 */
public final class InterfaceRegistry {
    private InterfaceRegistry() {}

    public enum Screen {
        LOGIN("login"), DOCTOR("doctor"), SECRETAIRE("secretaire"), CLIENT("client");

        private final String key;

        Screen(String key) {
            this.key = key;
        }

        public String key() {
            return key;
        }

        public static Screen parse(String value) {
            return Arrays.stream(values()).filter(screen -> screen.key.equalsIgnoreCase(value)).findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("Unknown screen: " + value));
        }

        /** The workspace screen of a staff role, if the role has one. */
        public static Optional<Screen> forRole(String role) {
            if ("doctor".equalsIgnoreCase(role)) return Optional.of(DOCTOR);
            if ("secretaire".equalsIgnoreCase(role)) return Optional.of(SECRETAIRE);
            return Optional.empty();
        }
    }

    /**
     * A block of a screen. {@code area} groups blocks that are ordered together (login: left column
     * and sign-in card; workspaces: the sidebar and the main column). A {@code locked} block cannot
     * be hidden; a {@code pinned} block has a fixed place.
     */
    public record Block(String id, String area, boolean locked, boolean pinned, boolean defaultVisible) {}

    public record Text(String key, int maxLength, boolean multiline) {}

    public record ScreenDef(String screen, List<Block> blocks, List<Text> texts, List<String> nav,
            List<String> stats, boolean hasPhoto) {
        public ScreenDef {
            texts = java.util.stream.Stream.concat(texts.stream(), java.util.stream.Stream.concat(
                    nav.stream().map(id -> new Text("nav:" + id, 48, false)),
                    stats.stream().map(id -> new Text("stats:" + id, 56, false))))
                    .toList();
        }

        public Optional<Text> text(String key) {
            return texts.stream().filter(text -> text.key().equals(key)).findFirst();
        }

        public Optional<Block> block(String id) {
            return blocks.stream().filter(block -> block.id().equals(id)).findFirst();
        }
    }

    private static final ScreenDef LOGIN = new ScreenDef("login",
            List.of(
                    new Block("brand", "left", false, false, true),
                    new Block("photo", "left", false, false, true),
                    new Block("welcome", "left", false, false, true),
                    // The client-space link sits under the sign-in form: it can be hidden, not moved.
                    new Block("form", "right", true, true, true),
                    new Block("patient", "right", false, true, true)),
            List.of(
                    new Text("brandName", 80, false),
                    new Text("photoAlt", 160, false),
                    new Text("welcomeTitle", 80, false),
                    new Text("welcomeText", 300, true),
                    new Text("formTitle", 80, false),
                    new Text("formSubtitle", 160, false),
                    new Text("footnote", 160, false),
                    new Text("patientLink", 120, false)),
            List.of(), List.of(), true);

    // Workspaces: the shell around every page. "fixed" blocks (brand, page title) are always shown;
    // the sidebar cards and the menu are ordered together; the banner and the indicators sit above
    // the page content.
    private static final ScreenDef DOCTOR = new ScreenDef("doctor",
            List.of(
                    new Block("brand", "fixed", false, true, true),
                    new Block("header", "fixed", false, true, true),
                    new Block("brief", "side", false, false, true),
                    new Block("nav", "side", false, false, true),
                    new Block("owner", "side", false, false, true),
                    new Block("banner", "main", false, false, false),
                    new Block("stats", "main", false, false, true)),
            List.of(
                    new Text("brandName", 60, false),
                    new Text("brandTagline", 60, false),
                    new Text("title", 80, false),
                    new Text("briefEyebrow", 40, false),
                    new Text("ownerEyebrow", 40, false),
                    new Text("banner", 300, true)),
            List.of("dashboard", "clients", "appointments", "treatments", "payments", "expenses", "messages", "materials"),
            List.of("today-visits", "next-7-days", "active-treatments", "assigned-clients", "unread-messages",
                    "pending-expenses"),
            false);

    private static final ScreenDef SECRETAIRE = new ScreenDef("secretaire",
            List.of(
                    new Block("brand", "fixed", false, true, true),
                    new Block("header", "fixed", false, true, true),
                    new Block("brief", "side", false, false, true),
                    new Block("nav", "side", false, false, true),
                    new Block("workspace", "side", false, false, true),
                    new Block("banner", "main", false, false, false)),
            List.of(
                    new Text("brandName", 60, false),
                    new Text("brandTagline", 60, false),
                    new Text("title", 80, false),
                    new Text("briefEyebrow", 40, false),
                    new Text("workspaceEyebrow", 40, false),
                    new Text("banner", 300, true)),
            List.of("home", "clients", "appointments", "online-requests", "payments", "expenses", "messages",
                    "materials", "dashboard"),
            List.of(),
            false);

    private static final ScreenDef CLIENT = new ScreenDef("client",
            List.of(
                    new Block("hero", "page", false, false, true),
                    new Block("services", "page", false, false, true),
                    new Block("gallery", "page", false, false, true),
                    new Block("pricing", "page", false, false, true),
                    new Block("about", "page", false, false, true),
                    new Block("testimonials", "page", false, false, false),
                    new Block("faq", "page", false, false, true),
                    new Block("contact", "page", false, false, true)),
            List.of(), List.of(), List.of(), false);

    public static ScreenDef of(Screen screen) {
        return switch (screen) {
            case LOGIN -> LOGIN;
            case DOCTOR -> DOCTOR;
            case SECRETAIRE -> SECRETAIRE;
            case CLIENT -> CLIENT;
        };
    }

    public static List<ScreenDef> all() {
        return List.of(DOCTOR, SECRETAIRE, CLIENT);
    }
}
