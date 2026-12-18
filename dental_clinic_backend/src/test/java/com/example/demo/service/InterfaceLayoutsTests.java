package com.example.demo.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.LongPredicate;

import org.junit.jupiter.api.Test;

import com.example.demo.dto.InterfaceDto.BlockState;
import com.example.demo.dto.InterfaceDto.ElementLayout;
import com.example.demo.dto.InterfaceDto.ElementPosition;
import com.example.demo.dto.InterfaceDto.ItemState;
import com.example.demo.dto.InterfaceDto.Layout;
import com.example.demo.dto.InterfaceDto.ScreenLayout;
import com.example.demo.service.InterfaceRegistry.Screen;

class InterfaceLayoutsTests {
    private static final LongPredicate NO_PHOTOS = id -> false;

    private static ScreenLayout withBlocks(ScreenLayout base, List<BlockState> blocks) {
        return new ScreenLayout(blocks, base.texts(), base.nav(), base.stats(), base.accent(), base.dividers(), base.photoId());
    }

    private static ScreenLayout withTexts(ScreenLayout base, Map<String, String> texts) {
        return new ScreenLayout(base.blocks(), texts, base.nav(), base.stats(), base.accent(), base.dividers(), base.photoId());
    }

    private static ScreenLayout withAccent(ScreenLayout base, String accent) {
        return new ScreenLayout(base.blocks(), base.texts(), base.nav(), base.stats(), accent, base.dividers(), base.photoId());
    }

    private static ScreenLayout withPhoto(ScreenLayout base, Long photoId) {
        return new ScreenLayout(base.blocks(), base.texts(), base.nav(), base.stats(), base.accent(), base.dividers(), photoId);
    }

    @Test
    void defaultsAreValidAndUnchangedByNormalizing() {
        Layout defaults = InterfaceLayouts.defaults();
        assertEquals(defaults, InterfaceLayouts.normalize(defaults, NO_PHOTOS));
        assertEquals(defaults, InterfaceLayouts.normalize(null, NO_PHOTOS));
    }

    @Test
    void defaultsMatchTheAppAsItIsToday() {
        ScreenLayout doctor = InterfaceLayouts.defaults(Screen.DOCTOR);
        assertFalse(doctor.blocks().stream().filter(b -> b.id().equals("banner")).findFirst().orElseThrow().visible());
        assertTrue(doctor.nav().stream().allMatch(ItemState::visible));
        assertTrue(doctor.texts().isEmpty());
        assertNull(doctor.accent());
    }

    @Test
    void blocksCanBeReorderedAndHidden() {
        ScreenLayout base = InterfaceLayouts.defaults(Screen.SECRETAIRE);
        List<BlockState> blocks = new ArrayList<>(base.blocks());
        java.util.Collections.reverse(blocks);
        blocks.set(0, new BlockState(blocks.get(0).id(), false));

        ScreenLayout result = InterfaceLayouts.normalize(Screen.SECRETAIRE, withBlocks(base, blocks), NO_PHOTOS);

        assertEquals(blocks, result.blocks());
    }

    @Test
    void unknownMissingOrDuplicateBlocksAreRefused() {
        ScreenLayout base = InterfaceLayouts.defaults(Screen.DOCTOR);
        List<BlockState> unknown = new ArrayList<>(base.blocks());
        unknown.set(1, new BlockState("script", true));
        List<BlockState> missing = new ArrayList<>(base.blocks());
        missing.remove(1);
        List<BlockState> duplicate = new ArrayList<>(base.blocks());
        duplicate.set(1, duplicate.get(2));

        for (List<BlockState> blocks : List.of(unknown, missing, duplicate)) {
            assertThrows(IllegalArgumentException.class,
                    () -> InterfaceLayouts.normalize(Screen.DOCTOR, withBlocks(base, blocks), NO_PHOTOS));
        }
    }

    @Test
    void theSignInFormCannotBeHidden() {
        ScreenLayout base = InterfaceLayouts.defaults(Screen.LOGIN);
        List<BlockState> blocks = base.blocks().stream()
                .map(b -> b.id().equals("form") ? new BlockState("form", false) : b).toList();

        assertThrows(IllegalArgumentException.class,
                () -> InterfaceLayouts.normalize(Screen.LOGIN, withBlocks(base, blocks), NO_PHOTOS));
    }

    @Test
    void theWholeWorkspaceMenuCanBeHidden() {
        ScreenLayout base = InterfaceLayouts.defaults(Screen.DOCTOR);
        List<ItemState> hidden = base.nav().stream().map(item -> new ItemState(item.id(), false)).toList();
        ScreenLayout layout = new ScreenLayout(base.blocks(), base.texts(), hidden, base.stats(), null, false, null);

        assertEquals(hidden, InterfaceLayouts.normalize(Screen.DOCTOR, layout, NO_PHOTOS).nav());
        assertEquals(hidden, InterfaceLayouts.repair(Screen.DOCTOR, layout).nav());
    }

    @Test
    void perDevicePlacementsAndRemovedElementsSurviveNormalizationAndReload() {
        ScreenLayout base = InterfaceLayouts.defaults(Screen.DOCTOR);
        Map<String, ElementLayout> elements = Map.of(
                "profile-name", new ElementLayout(true, "Care team", Map.of()),
                "search-field", new ElementLayout(false, "Find a visit",
                        Map.of("desktop", new ElementPosition(41.5, 73, 320))));
        ScreenLayout layout = new ScreenLayout(base.blocks(), base.texts(), base.nav(), base.stats(),
                null, false, null, elements);
        ScreenLayout saved = InterfaceLayouts.normalize(Screen.DOCTOR, layout, NO_PHOTOS);

        assertEquals(elements, saved.elements());
        assertEquals(elements, InterfaceLayouts.repair(Screen.DOCTOR, saved).elements());
    }

    @Test
    void publicPagePhotosMustBelongToTheCabinetAndKeepTheirDocumentPosition() {
        ScreenLayout base = InterfaceLayouts.defaults(Screen.CLIENT);
        Map<String, ElementLayout> elements = Map.of("hero-photo", new ElementLayout(false, "Consultation",
                Map.of("desktop", new ElementPosition(10, 60, 320, 1150.0)), 15L));
        ScreenLayout layout = new ScreenLayout(base.blocks(), base.texts(), base.nav(), base.stats(),
                null, false, null, elements);

        assertThrows(IllegalArgumentException.class, () -> InterfaceLayouts.normalize(Screen.CLIENT, layout, NO_PHOTOS));
        assertEquals(elements, InterfaceLayouts.normalize(Screen.CLIENT, layout, id -> id == 15L).elements());
        assertEquals(elements, InterfaceLayouts.repair(Screen.CLIENT, layout).elements());
    }

    @Test
    void textsAreCleanedAndLimited() {
        ScreenLayout base = InterfaceLayouts.defaults(Screen.LOGIN);
        ScreenLayout result = InterfaceLayouts.normalize(Screen.LOGIN, withTexts(base, Map.of(
                "welcomeTitle", "  Bienvenue  ",
                "welcomeText", "Ligne un\r\nLigne deux",
                "footnote", "   ")), NO_PHOTOS);

        assertEquals("Bienvenue", result.texts().get("welcomeTitle"));
        assertEquals("Ligne un\nLigne deux", result.texts().get("welcomeText"));
        assertFalse(result.texts().containsKey("footnote"), "a blank text falls back to the default wording");

        assertThrows(IllegalArgumentException.class, () -> InterfaceLayouts.normalize(Screen.LOGIN,
                withTexts(base, Map.of("welcomeTitle", "x".repeat(81))), NO_PHOTOS));
        assertThrows(IllegalArgumentException.class, () -> InterfaceLayouts.normalize(Screen.LOGIN,
                withTexts(base, Map.of("formTitle", "Two\nlines")), NO_PHOTOS));
        assertThrows(IllegalArgumentException.class, () -> InterfaceLayouts.normalize(Screen.LOGIN,
                withTexts(base, Map.of("password", "anything")), NO_PHOTOS));
        assertThrows(IllegalArgumentException.class, () -> InterfaceLayouts.normalize(Screen.LOGIN,
                withTexts(base, Map.of("formTitle", "bell\u0007")), NO_PHOTOS));
    }

    @Test
    void accentMustBeAReadableHexColour() {
        ScreenLayout base = InterfaceLayouts.defaults(Screen.DOCTOR);

        assertEquals("#1689E8", InterfaceLayouts.normalize(Screen.DOCTOR, withAccent(base, "#1689e8"), NO_PHOTOS).accent());
        assertNull(InterfaceLayouts.normalize(Screen.DOCTOR, withAccent(base, " "), NO_PHOTOS).accent());
        assertThrows(IllegalArgumentException.class,
                () -> InterfaceLayouts.normalize(Screen.DOCTOR, withAccent(base, "#FFD000"), NO_PHOTOS));
        assertThrows(IllegalArgumentException.class,
                () -> InterfaceLayouts.normalize(Screen.DOCTOR, withAccent(base, "red"), NO_PHOTOS));
    }

    @Test
    void contrastFollowsWcag() {
        assertEquals(21.0, InterfaceLayouts.contrastWithWhite("#000000"), 0.01);
        assertEquals(1.0, InterfaceLayouts.contrastWithWhite("#FFFFFF"), 0.01);
        assertEquals(3.6, InterfaceLayouts.contrastWithWhite("#1689E8"), 0.1);
    }

    @Test
    void onlyTheLoginPageTakesAPhotoAndOnlyFromTheSameCabinet() {
        assertEquals(5L, InterfaceLayouts.normalize(Screen.LOGIN,
                withPhoto(InterfaceLayouts.defaults(Screen.LOGIN), 5L), id -> id == 5L).photoId());
        assertThrows(IllegalArgumentException.class, () -> InterfaceLayouts.normalize(Screen.LOGIN,
                withPhoto(InterfaceLayouts.defaults(Screen.LOGIN), 6L), id -> id == 5L));
        assertThrows(IllegalArgumentException.class, () -> InterfaceLayouts.normalize(Screen.DOCTOR,
                withPhoto(InterfaceLayouts.defaults(Screen.DOCTOR), 5L), id -> true));
    }

    @Test
    void storedLayoutsAreRepairedAfterARegistryChange() {
        ScreenLayout stored = new ScreenLayout(
                List.of(new BlockState("stats", false), new BlockState("retired-block", true), new BlockState("brief", true),
                        new BlockState("header", false)),
                Map.of("title", "Mon cabinet", "oldKey", "x", "eyebrow", "y".repeat(500)),
                List.of(new ItemState("messages", true)),
                null, "#FFFF00", true, 9L);

        ScreenLayout repaired = InterfaceLayouts.repair(Screen.DOCTOR, stored);

        List<String> ids = repaired.blocks().stream().map(BlockState::id).toList();
        assertEquals(List.of("stats", "brief", "header", "brand", "nav", "owner", "banner"), ids);
        assertFalse(repaired.blocks().get(0).visible());
        assertFalse(repaired.blocks().get(2).visible(), "a removed page title stays removed");
        assertEquals(Map.of("title", "Mon cabinet"), repaired.texts());
        assertEquals("messages", repaired.nav().get(0).id());
        assertEquals(InterfaceRegistry.of(Screen.DOCTOR).nav().size(), repaired.nav().size());
        assertEquals(InterfaceRegistry.of(Screen.DOCTOR).stats().size(), repaired.stats().size());
        assertNull(repaired.accent(), "an unreadable stored colour falls back to the cabinet colour");
        assertNull(repaired.photoId(), "the doctor screen has no photo");
        assertEquals(repaired, InterfaceLayouts.normalize(Screen.DOCTOR, repaired, NO_PHOTOS));
    }

    @Test
    void repairShowsALockedBlockAgain() {
        ScreenLayout stored = withBlocks(InterfaceLayouts.defaults(Screen.LOGIN),
                InterfaceLayouts.defaults(Screen.LOGIN).blocks().stream()
                        .map(b -> new BlockState(b.id(), false)).toList());

        ScreenLayout repaired = InterfaceLayouts.repair(Screen.LOGIN, stored);

        assertTrue(repaired.blocks().stream().filter(b -> b.id().equals("form")).findFirst().orElseThrow().visible());
    }

    @Test
    void publishingTakesOnlyTheChosenScreens() {
        Layout live = InterfaceLayouts.defaults();
        Layout draft = live
                .with(Screen.LOGIN, withTexts(live.login(), Map.of("welcomeTitle", "Bonjour")))
                .with(Screen.DOCTOR, withAccent(live.doctor(), "#0E7C86"));

        assertEquals(List.of(Screen.LOGIN, Screen.DOCTOR), InterfaceLayouts.changedScreens(live, draft));

        Layout published = InterfaceLayouts.merge(live, draft, List.of(Screen.DOCTOR));
        assertEquals(live.login(), published.login());
        assertEquals(draft.doctor(), published.doctor());
        assertEquals(List.of(Screen.LOGIN), InterfaceLayouts.changedScreens(published, draft));
    }
}
