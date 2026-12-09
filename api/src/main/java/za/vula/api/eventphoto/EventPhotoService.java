package za.vula.api.eventphoto;

import java.io.IOException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.listing.ExternalListing;
import za.vula.api.repo.AttendanceRepo;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.TicketRepo;

@Service
public class EventPhotoService {
    private static final String POST_COLS = "p.id, p.caption, p.status, p.created_at, p.author_user_id";
    private final NamedParameterJdbcTemplate db;
    private final EventRepo events;
    private final TicketRepo tickets;
    private final AttendanceRepo attendance;
    private final OrganizerRepo organisers;
    private final EventPhotoQuota quota;

    public EventPhotoService(NamedParameterJdbcTemplate db, EventRepo events, TicketRepo tickets,
            AttendanceRepo attendance, OrganizerRepo organisers, EventPhotoQuota quota) {
        this.db = db;
        this.events = events;
        this.tickets = tickets;
        this.attendance = attendance;
        this.organisers = organisers;
        this.quota = quota;
    }

    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Map<String, Object> feed(UUID eventId, User viewer) {
        Event event = scoped(eventId, viewer);
        var params = p(event);
        var posts = db.queryForList("SELECT " + POST_COLS + " FROM event_community_photos p "
                + "WHERE p.event_id = :e AND p.audience_key = :audience AND p.status = 'published' "
                + "ORDER BY p.created_at DESC, p.id", params);
        var mine = viewer == null ? List.<Map<String, Object>>of() : db.queryForList(
                "SELECT " + POST_COLS + " FROM event_community_photos p WHERE p.event_id = :e "
                + "AND p.audience_key = :audience AND p.author_user_id = :u ORDER BY p.created_at DESC, p.id",
                params.addValue("u", viewer.getId()));
        boolean moderate = moderator(event, viewer);
        boolean eligible = mayPost(event, viewer, moderate);
        boolean canPost = eligible && available(eventId, viewer.getId());
        return Map.of("posts", views(eventId, viewer, posts), "myPosts", views(eventId, viewer, mine),
                "canPost", canPost, "canModerate", moderate);
    }

    @Transactional
    public Map<String, Object> create(UUID eventId, User actor, MultipartFile file, String caption, boolean consent) {
        Event event = scoped(eventId, actor);
        if (!mayPost(event, actor, moderator(event, actor))) {
            throw ApiException.forbidden("Only confirmed attendees and the event organiser can share photos after the event");
        }
        if (!consent) throw ApiException.bad("Confirm you have permission to share this photo");
        String text = EventPhotoRules.plain(caption, false);
        if (file == null || file.isEmpty() || file.getSize() > EventPhotoRules.MAX_INPUT) {
            throw ApiException.bad("Choose a JPG or PNG photo up to 2 MB");
        }
        if (!available(eventId, actor.getId())) throw ApiException.conflict("The photo limit has been reached");
        quota.take(actor.getId()); // Independent transaction: rejected images count as attempts.
        byte[] jpeg;
        try {
            jpeg = EventPhotoImage.reencode(file.getBytes());
        } catch (IOException ex) {
            throw ApiException.bad("That photo could not be read");
        }
        var locked = db.queryForList("""
                SELECT status, student_gated, campus, listing_type, cancelled_at, end_date_time = :end AS same_end
                FROM events WHERE id = :e FOR UPDATE
                """, Map.of("e", eventId, "end", event.getEndDateTime()));
        if (locked.isEmpty()) throw ApiException.notFound("Event not found");
        var current = locked.get(0);
        if (!"published".equals(current.get("status")) || "external".equals(current.get("listing_type"))
                || current.get("cancelled_at") != null
                || !Boolean.TRUE.equals(current.get("same_end"))
                || !key(event.isStudentGated(), event.getCampus()).equals(
                    key(Boolean.TRUE.equals(current.get("student_gated")), (String) current.get("campus")))) {
            throw ApiException.conflict("Event details changed. Refresh and try again");
        }
        if (!available(eventId, actor.getId())) throw ApiException.conflict("The photo limit has been reached");
        UUID post = UUID.randomUUID();
        db.update("""
                INSERT INTO event_community_photos (id, event_id, author_user_id, audience_key, caption, photo)
                VALUES (:id, :e, :u, :audience, :caption, :photo)
                """, p(event).addValue("id", post).addValue("u", actor.getId()).addValue("caption", text).addValue("photo", jpeg));
        return Map.of("id", post, "status", "pending");
    }

    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public byte[] image(UUID eventId, UUID photoId, User viewer) {
        Event event = scoped(eventId, viewer);
        var rows = db.queryForList("""
                SELECT p.photo FROM event_community_photos p
                WHERE p.event_id = :e AND p.id = :id AND p.audience_key = :audience
                  AND (p.status = 'published' OR (p.status = 'pending' AND (p.author_user_id = :u OR :moderator)))
                """, p(event).addValue("id", photoId).addValue("u", viewer == null ? null : viewer.getId(), java.sql.Types.OTHER)
                .addValue("moderator", moderator(event, viewer)));
        if (rows.isEmpty() || !(rows.get(0).get("photo") instanceof byte[] bytes)) throw ApiException.notFound("Photo not found");
        return bytes;
    }

    @Transactional
    public Map<String, Object> report(UUID eventId, UUID photoId, User reporter, String reason) {
        Event event = scoped(eventId, reporter);
        if (reporter == null) throw ApiException.unauthorized("Sign in to report a photo");
        String text = EventPhotoRules.plain(reason, true);
        var params = p(event).addValue("id", photoId).addValue("u", reporter.getId()).addValue("reason", text);
        if (db.queryForList("""
                SELECT id FROM event_community_photos
                WHERE event_id = :e AND id = :id AND audience_key = :audience AND status = 'published'
                  AND author_user_id <> :u FOR UPDATE
                """, params).isEmpty()) throw ApiException.notFound("Photo not found");
        db.update("""
                INSERT INTO event_community_photo_reports(photo_id, reporter_user_id, reason)
                VALUES (:id, :u, :reason)
                ON CONFLICT (photo_id, reporter_user_id) DO NOTHING
                """, params);
        return Map.of("reported", true);
    }

    @Transactional
    public void removeOwn(UUID eventId, UUID photoId, User actor) {
        Event event = scoped(eventId, actor);
        if (actor == null) throw ApiException.unauthorized("Sign in to remove a photo");
        int changed = db.update("""
                UPDATE event_community_photos SET status='removed', caption=NULL, photo=NULL,
                   moderated_by=:u, moderated_at=now(), moderation_reason='removed by author'
                WHERE event_id=:e AND id=:id AND author_user_id=:u AND status <> 'removed'
                """, p(event).addValue("id", photoId).addValue("u", actor.getId()));
        if (changed != 1) throw ApiException.notFound("Photo not found");
    }

    @Transactional(readOnly = true, isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Map<String, Object> review(UUID eventId, User actor) {
        Event event = scoped(eventId, actor);
        requireModerator(event, actor);
        var rows = db.queryForList("SELECT " + POST_COLS + ", "
                + "(SELECT count(*) FROM event_community_photo_reports r WHERE r.photo_id = p.id) AS report_count "
                + "FROM event_community_photos p WHERE p.event_id = :e AND p.audience_key = :audience "
                + "AND (p.status = 'pending' OR (p.status = 'published' "
                + "AND EXISTS (SELECT 1 FROM event_community_photo_reports r WHERE r.photo_id = p.id))) "
                + "ORDER BY p.created_at ASC, p.id", p(event));
        return Map.of("posts", views(eventId, actor, rows));
    }

    @Transactional
    public Map<String, Object> moderate(UUID eventId, UUID photoId, User actor, String action, String reason) {
        Event event = scoped(eventId, actor);
        requireModerator(event, actor);
        boolean approve = "approve".equals(action);
        if (!approve && !"remove".equals(action)) throw ApiException.bad("Choose approve or remove");
        String text = EventPhotoRules.plain(reason, !approve);
        var params = p(event).addValue("id", photoId).addValue("u", actor.getId()).addValue("reason", text);
        int changed = approve ? db.update("""
                UPDATE event_community_photos SET status='published', moderated_by=:u, moderated_at=now()
                WHERE id=:id AND event_id=:e AND audience_key=:audience AND status='pending'
                """, params) : db.update("""
                UPDATE event_community_photos SET status='removed', caption=NULL, photo=NULL,
                    moderated_by=:u, moderated_at=now(), moderation_reason=:reason
                WHERE id=:id AND event_id=:e AND audience_key=:audience AND status IN ('pending', 'published')
                """, params);
        if (changed != 1) throw ApiException.notFound("Photo not found");
        return Map.of("status", approve ? "published" : "removed");
    }

    private Event scoped(UUID id, User viewer) {
        var event = events.findById(id).orElseThrow(() -> ApiException.notFound("Event not found"));
        boolean listing = "published".equals(event.getStatus()) && event.getCancelledAt() == null && !ExternalListing.isExternal(event);
        if (!EventPhotoRules.visible(listing, event.isStudentGated(), event.getCampus(),
                viewer != null && viewer.isCampusVerified(), viewer == null ? null : viewer.getCampus())) {
            throw ApiException.notFound("Event not found");
        }
        return event;
    }

    private boolean mayPost(Event event, User viewer, boolean ownsEvent) {
        if (viewer == null || event.getEndDateTime() == null || OffsetDateTime.now().isBefore(event.getEndDateTime())) return false;
        if (ownsEvent) return true;
        UUID id = event.getId(), user = viewer.getId();
        if (tickets.existsByEventIdAndUserIdAndStatusIn(id, user, List.of("used"))) return true;
        return attendance.findByEventIdAndUserIdOrderByCheckedInAtAsc(id, user).stream()
                .anyMatch(row -> EventPhotoRules.staffConfirmed(row.getStaffId() != null, row.getMethod(), row.isFlagged()));
    }

    private boolean moderator(Event event, User user) {
        return user != null && organisers.findByUserId(user.getId())
                .filter(o -> o.isApproved() && o.getId().equals(event.getOrganizerId())).isPresent();
    }

    private void requireModerator(Event event, User user) {
        if (!moderator(event, user)) throw ApiException.forbidden("Only this event’s organiser can review photos");
    }

    private boolean available(UUID event, UUID author) {
        var rows = db.queryForList("""
                SELECT count(*) AS total, count(*) FILTER (WHERE author_user_id = :u) AS mine
                FROM event_community_photos WHERE event_id = :e
                """, Map.of("e", event, "u", author));
        return ((Number) rows.get(0).get("total")).longValue() < EventPhotoRules.MAX_POSTS_PER_EVENT
                && ((Number) rows.get(0).get("mine")).longValue() < EventPhotoRules.MAX_POSTS_PER_PERSON;
    }

    private static String key(boolean campusOnly, String campus) {
        if (!campusOnly) return "public";
        return "campus:" + (campus == null ? "" : campus.strip().toLowerCase(Locale.ROOT));
    }

    private MapSqlParameterSource p(Event event) {
        // A later expansion of the event audience must not widen consent for old photos.
        return new MapSqlParameterSource("e", event.getId()).addValue("audience", key(event.isStudentGated(), event.getCampus()));
    }

    private static List<Map<String, Object>> views(UUID event, User viewer, List<Map<String, Object>> rows) {
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            Map<String, Object> view = new LinkedHashMap<>();
            view.put("id", row.get("id"));
            view.put("caption", row.get("caption"));
            view.put("status", row.get("status"));
            view.put("createdAt", row.get("created_at"));
            view.put("owned", viewer != null && viewer.getId().equals(row.get("author_user_id")));
            if (row.containsKey("report_count")) view.put("reportCount", row.get("report_count"));
            if (!"removed".equals(row.get("status"))) {
                view.put("photoUrl", "/api/v1/events/" + event + "/community-photos/" + row.get("id") + "/image");
            }
            result.add(view);
        }
        return result;
    }
}
