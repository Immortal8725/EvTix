package za.vula.api.eventphoto;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HomePhotoController {
    // Anonymous even for signed-in callers. Both original consent and current audience
    // must be public. Image bytes are still served by the existing access-checked endpoint.
    static final String PUBLIC_RECAPS = """
        SELECT p.id, p.caption, p.created_at, e.id AS event_id, e.slug, e.title, e.city
        FROM event_community_photos p
        JOIN events e ON e.id = p.event_id
        WHERE p.status = 'published'
          AND p.photo IS NOT NULL
          AND p.audience_key = 'public'
          AND e.status = 'published'
          AND e.cancelled_at IS NULL
          AND e.student_gated IS FALSE
          AND e.listing_type IN ('azantix', 'drop_in')
          AND e.end_date_time <= CURRENT_TIMESTAMP
          AND p.created_at >= CURRENT_TIMESTAMP - INTERVAL '45 days'
          AND length(trim(e.title)) >= 3
          AND e.title !~* '^[[:space:]]*(test|testing|demo|sample|dummy)([[:space:][:punct:]]|$)'
        ORDER BY p.created_at DESC, p.id DESC
        LIMIT 12
        """;

    private final NamedParameterJdbcTemplate db;
    public HomePhotoController(NamedParameterJdbcTemplate db) { this.db = db; }

    @GetMapping("/api/v1/events/community-photo-feed")
    public ResponseEntity<Map<String, Object>> publicRecaps() {
        List<Map<String, Object>> posts = db.queryForList(PUBLIC_RECAPS, Map.of()).stream()
                .map(HomePhotoController::publicPost).toList();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("posts", posts));
    }

    static Map<String, Object> publicPost(Map<String, Object> row) {
        Map<String, Object> card = new LinkedHashMap<>();
        card.put("id", row.get("id"));
        card.put("caption", row.get("caption"));
        card.put("createdAt", row.get("created_at"));
        card.put("eventSlug", row.get("slug"));
        card.put("eventTitle", row.get("title"));
        card.put("city", row.get("city"));
        card.put("photoUrl", "/api/v1/events/" + row.get("event_id") + "/community-photos/" + row.get("id") + "/image");
        return card;
    }
}
