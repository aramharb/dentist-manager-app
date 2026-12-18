package com.example.demo.service;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.demo.dto.InterfaceDto;
import com.example.demo.dto.InterfaceDto.Layout;
import com.example.demo.entity.Cabinet;
import com.example.demo.exception.ResourceNotFoundException;
import com.example.demo.repository.CabinetRepository;
import com.example.demo.security.ClinicPrincipal;
import com.example.demo.service.InterfaceRegistry.Screen;

import tools.jackson.databind.ObjectMapper;

/**
 * Interface studio of a cabinet: the manager's draft, the published versions and the studio photos.
 * Every query names the cabinet explicitly; the cabinet comes from the manager's login, from the path
 * of an admin route.
 */
@Service
public class CabinetInterfaceService {
    /** Uploads are kept for the version history; this bounds what one cabinet can store. */
    public static final int MAX_IMAGES_PER_CABINET = 60;

    public record Image(String contentType, byte[] data) {}

    private record Draft(Layout layout, int revision, LocalDateTime updatedAt) {}

    private record Live(int version, Layout layout) {}

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    private final CabinetRepository cabinetRepository;
    private final RecordAccessLogService accessLog;

    public CabinetInterfaceService(JdbcTemplate jdbc, ObjectMapper objectMapper, CabinetRepository cabinetRepository,
            RecordAccessLogService accessLog) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
        this.cabinetRepository = cabinetRepository;
        this.accessLog = accessLog;
    }

    // ------------------------------------------------------------------ manager and admin

    /** The cabinet an admin asked for; managers never name one, theirs comes from their login. */
    @Transactional(readOnly = true)
    public Long requireCabinet(Long cabinetId) {
        if (!cabinetRepository.existsById(cabinetId)) throw new ResourceNotFoundException("Cabinet", cabinetId);
        return cabinetId;
    }

    @Transactional(readOnly = true)
    public InterfaceDto.ManagerState state(Long cabinetId) {
        Optional<Live> live = live(cabinetId);
        Layout liveLayout = live.map(Live::layout).orElseGet(InterfaceLayouts::defaults);
        Draft draft = draft(cabinetId).orElseGet(() -> new Draft(liveLayout, 0, null));
        List<String> changed = InterfaceLayouts.changedScreens(liveLayout, draft.layout()).stream()
                .filter(screen -> screen != Screen.LOGIN).map(Screen::key).toList();
        return new InterfaceDto.ManagerState(draft.layout(), draft.revision(), draft.updatedAt(),
                live.map(Live::version).orElse(null), liveLayout, changed);
    }

    @Transactional
    public InterfaceDto.ManagerState saveDraft(ClinicPrincipal actor, InterfaceDto.DraftRequest request) {
        return saveDraft(actor, actor.requireCabinetId(), request);
    }

    @Transactional
    public InterfaceDto.ManagerState saveDraft(ClinicPrincipal actor, Long cabinetId, InterfaceDto.DraftRequest request) {
        int current = lockDraft(cabinetId);
        if (request.revision() != current) {
            throw new BusinessRuleException(
                    "The interface was changed in another window. Reload the studio to see the latest version.");
        }
        Layout previous = draft(cabinetId).map(Draft::layout)
                .orElseGet(() -> live(cabinetId).map(Live::layout).orElseGet(InterfaceLayouts::defaults));
        Layout layout = InterfaceLayouts.normalize(request.layout().with(Screen.LOGIN, null),
                photoId -> photoBelongs(cabinetId, photoId))
                .with(Screen.LOGIN, previous.login());
        jdbc.update("""
                update cabinet_interface
                set draft = ?::jsonb, draft_revision = draft_revision + 1, draft_updated_at = now(), draft_updated_by = ?
                where cabinet_id = ?
                """, json(layout), actor.userId(), cabinetId);
        return state(cabinetId);
    }

    @Transactional
    public InterfaceDto.ManagerState publish(ClinicPrincipal actor, InterfaceDto.PublishRequest request, String address) {
        return publish(actor, actor.requireCabinetId(), request, address);
    }

    @Transactional
    public InterfaceDto.ManagerState publish(ClinicPrincipal actor, Long cabinetId, InterfaceDto.PublishRequest request,
            String address) {
        Set<Screen> screens = request.screens().stream().map(Screen::parse)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        if (screens.contains(Screen.LOGIN)) {
            throw new BusinessRuleException("The sign-in page is shared by all clinics.");
        }
        lockDraft(cabinetId);
        Layout live = live(cabinetId).map(Live::layout).orElseGet(InterfaceLayouts::defaults);
        Layout draft = draft(cabinetId).map(Draft::layout).orElse(live);
        List<Screen> toPublish = InterfaceLayouts.changedScreens(live, draft).stream().filter(screens::contains).toList();
        if (toPublish.isEmpty()) throw new BusinessRuleException("There is no change to publish on these screens.");

        Layout published = InterfaceLayouts.merge(live, draft, toPublish);
        String summary = blankToNull(request.summary());
        int version = insertVersion(actor, cabinetId, published, toPublish,
                summary != null ? summary : "Published: " + keys(toPublish));
        accessLog.recordIn(cabinetId, actor, "UPDATE", "interface", (long) version, address);
        return state(cabinetId);
    }

    /** Puts an old version back online as a new version, and makes it the draft too. */
    @Transactional
    public InterfaceDto.ManagerState restore(ClinicPrincipal actor, int versionNo, String address) {
        Long cabinetId = actor.requireCabinetId();
        lockDraft(cabinetId);
        Layout restored = jdbc.query(
                "select layout::text from cabinet_interface_version where cabinet_id = ? and version_no = ?",
                (rs, row) -> InterfaceLayouts.repair(parse(rs.getString(1))), cabinetId, versionNo)
                .stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Interface version", (long) versionNo));
        Layout live = live(cabinetId).map(Live::layout).orElseGet(InterfaceLayouts::defaults);
        restored = restored.with(Screen.LOGIN, live.login());
        List<Screen> changed = InterfaceLayouts.changedScreens(live, restored);
        if (changed.isEmpty()) throw new BusinessRuleException("This version is already the one online.");

        int version = insertVersion(actor, cabinetId, restored, changed, "Restored version " + versionNo);
        jdbc.update("""
                update cabinet_interface
                set draft = ?::jsonb, draft_revision = draft_revision + 1, draft_updated_at = now(), draft_updated_by = ?
                where cabinet_id = ?
                """, json(restored), actor.userId(), cabinetId);
        accessLog.record(actor, "UPDATE", "interface", (long) version, address);
        return state(cabinetId);
    }

    @Transactional(readOnly = true)
    public List<InterfaceDto.Version> versions(Long cabinetId) {
        Integer liveVersion = live(cabinetId).map(Live::version).orElse(null);
        return jdbc.query("""
                select version_no, screens, summary, published_by_name, published_at
                from cabinet_interface_version where cabinet_id = ? order by version_no desc limit 100
                """, (rs, row) -> {
            int version = rs.getInt(1);
            Timestamp at = rs.getTimestamp(5);
            return new InterfaceDto.Version(version, Arrays.asList(rs.getString(2).split(",")), rs.getString(3),
                    rs.getString(4), at == null ? null : at.toLocalDateTime(),
                    liveVersion != null && liveVersion == version);
        }, cabinetId);
    }

    @Transactional
    public InterfaceDto.ImageUploaded uploadImage(ClinicPrincipal actor, byte[] data) {
        return uploadImage(actor, actor.requireCabinetId(), data);
    }

    @Transactional
    public InterfaceDto.ImageUploaded uploadImage(ClinicPrincipal actor, Long cabinetId, byte[] data) {
        String contentType = ImageTypes.requireImage(data);
        Integer count = jdbc.queryForObject("select count(*) from cabinet_interface_image where cabinet_id = ?",
                Integer.class, cabinetId);
        if (count != null && count >= MAX_IMAGES_PER_CABINET) {
            throw new BusinessRuleException("This cabinet has reached its limit of " + MAX_IMAGES_PER_CABINET + " studio photos.");
        }
        Long id = jdbc.queryForObject("""
                insert into cabinet_interface_image (cabinet_id, content_type, data, uploaded_by)
                values (?, ?, ?, ?) returning id
                """, Long.class, cabinetId, contentType, data, actor.userId());
        return new InterfaceDto.ImageUploaded(id, contentType);
    }

    @Transactional(readOnly = true)
    public Optional<Image> image(Long cabinetId, Long imageId) {
        return jdbc.query("select content_type, data from cabinet_interface_image where id = ? and cabinet_id = ?",
                (rs, row) -> new Image(rs.getString(1), rs.getBytes(2)), imageId, cabinetId).stream().findFirst();
    }

    // ------------------------------------------------------------------ staff workspaces

    /** The live layout of the caller's own workspace (defaults while nothing is published). */
    @Transactional(readOnly = true)
    public InterfaceDto.Published forStaff(ClinicPrincipal actor) {
        Screen screen = Screen.forRole(actor.role()).orElseThrow(
                () -> new MessagingAccessDeniedException("Only doctors and secretaries have a workspace layout."));
        Optional<Live> live = live(actor.requireCabinetId());
        Layout layout = live.map(Live::layout).orElseGet(InterfaceLayouts::defaults);
        return new InterfaceDto.Published(live.map(Live::version).orElse(null), screen.key(), layout.get(screen));
    }

    @Transactional(readOnly = true)
    public InterfaceDto.Published forPublicCabinet(Long cabinetId) {
        requireActiveCabinet(cabinetId);
        Optional<Live> live = live(cabinetId);
        return new InterfaceDto.Published(live.map(Live::version).orElse(null), Screen.CLIENT.key(),
                live.map(version -> version.layout().client()).orElseGet(() -> InterfaceLayouts.defaults(Screen.CLIENT)));
    }

    @Transactional(readOnly = true)
    public Optional<Image> publicImage(Long cabinetId, Long imageId) {
        var layout = forPublicCabinet(cabinetId).layout();
        if (layout.elements().values().stream().noneMatch(element -> imageId.equals(element.imageId()))) {
            return Optional.empty();
        }
        return image(cabinetId, imageId);
    }

    private void requireActiveCabinet(Long cabinetId) {
        cabinetRepository.findById(cabinetId).filter(cabinet -> Boolean.TRUE.equals(cabinet.getActive()))
                .orElseThrow(() -> new ResourceNotFoundException("Cabinet", cabinetId));
    }

    private boolean photoBelongs(Long cabinetId, long photoId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from cabinet_interface_image where cabinet_id = ? and id = ?)
                """, Boolean.class, cabinetId, photoId));
    }

    // ------------------------------------------------------------------ storage

    /** Creates the draft row when missing, locks it for this transaction and returns its revision. */
    private int lockDraft(Long cabinetId) {
        Layout initial = live(cabinetId).map(Live::layout).orElseGet(InterfaceLayouts::defaults);
        jdbc.update("insert into cabinet_interface (cabinet_id, draft) values (?, ?::jsonb) on conflict (cabinet_id) do nothing",
                cabinetId, json(initial));
        Integer revision = jdbc.queryForObject(
                "select draft_revision from cabinet_interface where cabinet_id = ? for update", Integer.class, cabinetId);
        return revision == null ? 0 : revision;
    }

    private Optional<Draft> draft(Long cabinetId) {
        return jdbc.query("select draft::text, draft_revision, draft_updated_at from cabinet_interface where cabinet_id = ?",
                (rs, row) -> {
                    Timestamp at = rs.getTimestamp(3);
                    return new Draft(InterfaceLayouts.repair(parse(rs.getString(1))), rs.getInt(2),
                            at == null ? null : at.toLocalDateTime());
                }, cabinetId).stream().findFirst();
    }

    private Optional<Live> live(Long cabinetId) {
        return jdbc.query("""
                select version_no, layout::text from cabinet_interface_version
                where cabinet_id = ? order by version_no desc limit 1
                """, (rs, row) -> new Live(rs.getInt(1), InterfaceLayouts.repair(parse(rs.getString(2)))), cabinetId)
                .stream().findFirst();
    }

    private int insertVersion(ClinicPrincipal actor, Long cabinetId, Layout layout, List<Screen> screens, String summary) {
        Integer next = jdbc.queryForObject(
                "select coalesce(max(version_no), 0) + 1 from cabinet_interface_version where cabinet_id = ?",
                Integer.class, cabinetId);
        int version = next == null ? 1 : next;
        jdbc.update("""
                insert into cabinet_interface_version
                    (cabinet_id, version_no, layout, screens, summary, published_by, published_by_name)
                select ?, ?, ?::jsonb, ?, ?, l.id, l.full_name from login l where l.id = ?
                """, cabinetId, version, json(layout), keys(screens), summary, actor.userId(), actor.userId());
        return version;
    }

    private String json(Layout layout) {
        return objectMapper.writeValueAsString(layout);
    }

    private Layout parse(String json) {
        return json == null ? null : objectMapper.readValue(json, Layout.class);
    }

    private static String keys(List<Screen> screens) {
        return screens.stream().map(Screen::key).collect(Collectors.joining(","));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
