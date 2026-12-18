package com.example.demo.dto;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import com.example.demo.service.InterfaceRegistry.Screen;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Layouts of the interface studio and the requests around them. */
public class InterfaceDto {

    /** A block of a screen and whether it is shown. The list order is the display order. */
    public record BlockState(String id, boolean visible) {}

    /** A menu entry or an indicator card and whether it is shown. The list order is the display order. */
    public record ItemState(String id, boolean visible) {}

    public record ElementPosition(double x, double y, double width, Double pageY) {
        public ElementPosition(double x, double y, double width) {
            this(x, y, width, null);
        }
    }

    public record ElementLayout(boolean hidden, String text, Map<String, ElementPosition> positions, Long imageId) {
        public ElementLayout(boolean hidden, String text, Map<String, ElementPosition> positions) {
            this(hidden, text, positions, null);
        }
    }

    /**
     * One screen as the manager arranged it. {@code texts} only holds overridden wording (a missing
     * key means the default text). A null {@code accent} means the cabinet colour; a null
     * {@code photoId} means the default picture.
     */
    public record ScreenLayout(List<BlockState> blocks, Map<String, String> texts, List<ItemState> nav,
            List<ItemState> stats, String accent, boolean dividers, Long photoId,
            Map<String, ElementLayout> elements) {
        public ScreenLayout(List<BlockState> blocks, Map<String, String> texts, List<ItemState> nav,
                List<ItemState> stats, String accent, boolean dividers, Long photoId) {
            this(blocks, texts, nav, stats, accent, dividers, photoId, Map.of());
        }
    }

    /** The three screens of a cabinet. A null screen means the default layout. */
    public record Layout(ScreenLayout login, ScreenLayout doctor, ScreenLayout secretaire, ScreenLayout client) {
        public Layout(ScreenLayout login, ScreenLayout doctor, ScreenLayout secretaire) {
            this(login, doctor, secretaire, null);
        }

        public ScreenLayout get(Screen screen) {
            return switch (screen) {
                case LOGIN -> login;
                case DOCTOR -> doctor;
                case SECRETAIRE -> secretaire;
                case CLIENT -> client;
            };
        }

        public Layout with(Screen screen, ScreenLayout layout) {
            return switch (screen) {
                case LOGIN -> new Layout(layout, doctor, secretaire, client);
                case DOCTOR -> new Layout(login, layout, secretaire, client);
                case SECRETAIRE -> new Layout(login, doctor, layout, client);
                case CLIENT -> new Layout(login, doctor, secretaire, layout);
            };
        }
    }

    /** Saves the draft. {@code revision} is the one the editor loaded; a newer draft is never overwritten. */
    public record DraftRequest(@NotNull Integer revision, @NotNull Layout layout) {}

    public record PublishRequest(@NotEmpty List<String> screens, @Size(max = 200) String summary) {}

    /**
     * What the studio works with: the draft, the live layout, and which screens differ between them.
     * {@code liveVersion} is null while nothing has been published (the app shows its defaults).
     */
    public record ManagerState(Layout draft, int revision, LocalDateTime draftUpdatedAt, Integer liveVersion,
            Layout live, List<String> changedScreens) {}

    public record Version(int version, List<String> screens, String summary, String publishedBy,
            LocalDateTime publishedAt, boolean live) {}

    /** The live layout of the signed-in staff member's workspace. */
    public record Published(Integer version, String screen, ScreenLayout layout) {}

    public record ImageUploaded(Long id, String contentType) {}
}
