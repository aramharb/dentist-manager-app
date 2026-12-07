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

        service.saveDraft(manager, new InterfaceDto.DraftRequest(3, InterfaceLayouts.defaults()));

        verify(jdbc).update(contains("set draft"), anyString(), eq(1L), eq(7L));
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
    void theLoginPageOfAnInactiveOrUnknownCabinetIsNotFound() {
        Cabinet inactive = new Cabinet();
        inactive.setActive(false);
        when(cabinets.findByCodeIgnoreCase("closed")).thenReturn(Optional.of(inactive));
        when(cabinets.findByCodeIgnoreCase("nope")).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> service.forLogin("closed"));
        assertThrows(ResourceNotFoundException.class, () -> service.forLogin("nope"));
    }

    @Test
    void theLoginPageShowsDefaultsUntilSomethingIsPublished() {
        Cabinet cabinet = new Cabinet();
        cabinet.setName("Sereno Dental Suite");
        when(cabinets.findByCodeIgnoreCase("sereno")).thenReturn(Optional.of(cabinet));

        InterfaceDto.LoginInterface login = service.forLogin("sereno");

        assertEquals("Sereno Dental Suite", login.cabinetName());
        assertEquals(InterfaceLayouts.defaults(Screen.LOGIN), login.layout());
        assertTrue(!login.hasPhoto());
        assertTrue(service.loginPhoto("sereno").isEmpty());
    }
}
