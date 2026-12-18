package com.example.demo.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;

import com.example.demo.dto.InterfaceDto;
import com.example.demo.dto.InterfaceDto.Layout;
import com.example.demo.dto.InterfaceDto.ScreenLayout;
import com.example.demo.entity.Cabinet;
import com.example.demo.exception.ResourceNotFoundException;
import com.example.demo.repository.CabinetRepository;
import com.example.demo.security.ClinicPrincipal;
import com.example.demo.service.InterfaceRegistry.Screen;

import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

class CabinetInterfaceServiceTests {
    private JdbcTemplate jdbc;
    private CabinetRepository cabinets;
    private CabinetInterfaceService service;
    private final ObjectMapper mapper = JsonMapper.builder().build();
    private final ClinicPrincipal manager = new ClinicPrincipal(1L, "boss", "manager", 7L);

    @BeforeEach
    void setUp() {
        jdbc = mock(JdbcTemplate.class);
        cabinets = mock(CabinetRepository.class);
        service = new CabinetInterfaceService(jdbc, mapper, cabinets, mock(RecordAccessLogService.class));
    }

    @Test
    void aLayoutSurvivesTheJsonRoundTrip() {
        Layout layout = InterfaceLayouts.defaults().with(Screen.LOGIN, new ScreenLayout(
                InterfaceLayouts.defaults(Screen.LOGIN).blocks(), Map.of("welcomeTitle", "Bienvenue"),
                java.util.List.of(), java.util.List.of(), "#0E7C86", true, 4L));

        Layout back = mapper.readValue(mapper.writeValueAsString(layout), Layout.class);

        assertEquals(layout, back);
    }

    @Test
    void aDraftSavedFromAnOutdatedWindowIsRefused() {
        when(jdbc.queryForObject(contains("for update"), eq(Integer.class), eq(7L))).thenReturn(3);

        InterfaceDto.DraftRequest stale = new InterfaceDto.DraftRequest(2, InterfaceLayouts.defaults());

        assertThrows(BusinessRuleException.class, () -> service.saveDraft(manager, stale));
        verify(jdbc, never()).update(contains("set draft"), any(), any(), any());
    }

    @Test
    void aDraftIsSavedForTheManagersOwnCabinet() {
        when(jdbc.queryForObject(contains("for update"), eq(Integer.class), eq(7L))).thenReturn(3);
        ScreenLayout doctor = InterfaceLayouts.defaults(Screen.DOCTOR);
        Layout draft = InterfaceLayouts.defaults()
                .with(Screen.DOCTOR, new ScreenLayout(doctor.blocks(),
                        Map.of("nav:clients", "Patient directory", "stats:today-visits", "Visits today"),
                        doctor.nav(), doctor.stats(), null, false, null))
                .with(Screen.LOGIN, new ScreenLayout(InterfaceLayouts.defaults(Screen.LOGIN).blocks(),
                        Map.of("brandName", "Private cabinet branding"), null, null, null, false, null));

        service.saveDraft(manager, new InterfaceDto.DraftRequest(3, draft));

        ArgumentCaptor<String> saved = ArgumentCaptor.forClass(String.class);
        verify(jdbc).update(contains("set draft"), saved.capture(), eq(1L), eq(7L));
        Layout persisted = mapper.readValue(saved.getValue(), Layout.class);
        assertEquals(draft.doctor().texts(), persisted.doctor().texts());
        assertEquals(InterfaceLayouts.defaults(Screen.LOGIN), persisted.login());
    }

    @Test
    void anAdminSavesTheDraftOfTheCabinetTheyOpened() {
        ClinicPrincipal admin = new ClinicPrincipal(9L, "admin", "admin", null);
        when(jdbc.queryForObject(contains("for update"), eq(Integer.class), eq(5L))).thenReturn(1);

        service.saveDraft(admin, 5L, new InterfaceDto.DraftRequest(1, InterfaceLayouts.defaults()));

        verify(jdbc).update(contains("set draft"), anyString(), eq(9L), eq(5L));
    }

    @Test
    void anUnknownCabinetCannotBeOpened() {
        assertThrows(ResourceNotFoundException.class, () -> service.requireCabinet(404L));
    }

    @Test
    void anInvalidDraftIsRefusedBeforeAnythingIsWritten() {
        when(jdbc.queryForObject(contains("for update"), eq(Integer.class), eq(7L))).thenReturn(0);
        Layout tooLong = InterfaceLayouts.defaults().with(Screen.DOCTOR, new ScreenLayout(
                InterfaceLayouts.defaults(Screen.DOCTOR).blocks(), Map.of("title", "x".repeat(200)),
                null, null, null, false, null));

        assertThrows(IllegalArgumentException.class,
                () -> service.saveDraft(manager, new InterfaceDto.DraftRequest(0, tooLong)));
        verify(jdbc, never()).update(contains("set draft"), any(), any(), any());
    }

    @Test
    void publishingWithoutChangesIsRefused() {
        InterfaceDto.PublishRequest request = new InterfaceDto.PublishRequest(java.util.List.of("doctor"), null);

        assertThrows(BusinessRuleException.class, () -> service.publish(manager, request, "127.0.0.1"));
    }

    @Test
    void staffReadTheirOwnScreenAndOthersHaveNone() {
        InterfaceDto.Published doctor = service.forStaff(new ClinicPrincipal(2L, "doc", "doctor", 7L));
        assertEquals("doctor", doctor.screen());
        assertNull(doctor.version());
        assertEquals(InterfaceLayouts.defaults(Screen.DOCTOR), doctor.layout());

        assertThrows(MessagingAccessDeniedException.class, () -> service.forStaff(manager));
    }

    @Test
    void onlyPicturesAreAccepted() {
        byte[] svg = "<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>".getBytes();

        assertThrows(IllegalArgumentException.class, () -> service.uploadImage(manager, svg));
    }

    @Test
    void theSharedLoginCannotBePublishedFromACabinetDraft() {
        InterfaceDto.PublishRequest request = new InterfaceDto.PublishRequest(java.util.List.of("login"), null);

        assertThrows(BusinessRuleException.class, () -> service.publish(manager, request, "127.0.0.1"));
        assertTrue(InterfaceRegistry.all().stream().noneMatch(screen -> screen.screen().equals("login")));
    }

    @Test
    void anActiveCabinetWithoutAPublicationShowsOnlyTheDefaultClientPage() {
        Cabinet active = new Cabinet();
        active.setActive(true);
        when(cabinets.findById(7L)).thenReturn(Optional.of(active));

        assertEquals(InterfaceLayouts.defaults(Screen.CLIENT), service.forPublicCabinet(7L).layout());
        assertTrue(service.publicImage(7L, 99L).isEmpty());
        verify(jdbc, never()).queryForObject(contains("draft"), eq(Integer.class), eq(7L));
    }

    @Test
    void anInactiveCabinetDoesNotExposeItsWorkspaceOrMedia() {
        Cabinet inactive = new Cabinet();
        inactive.setActive(false);
        when(cabinets.findById(7L)).thenReturn(Optional.of(inactive));

        assertThrows(ResourceNotFoundException.class, () -> service.forPublicCabinet(7L));
        assertThrows(ResourceNotFoundException.class, () -> service.publicImage(7L, 99L));
    }
}
