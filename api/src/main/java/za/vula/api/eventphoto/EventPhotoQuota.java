package za.vula.api.eventphoto;

import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;

/** Charge the authenticated account before reading or decoding the upload, even if decoding fails. */
@Component
public class EventPhotoQuota {
    private final NamedParameterJdbcTemplate db;

    public EventPhotoQuota(NamedParameterJdbcTemplate db) {
        this.db = db;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void take(UUID user) {
        int changed = db.update("""
                INSERT INTO event_community_photo_upload_quota(user_id, window_start, attempts)
                VALUES (:u, date_trunc('hour', now()), 1)
                ON CONFLICT (user_id) DO UPDATE SET
                    window_start = excluded.window_start,
                    attempts = CASE WHEN event_community_photo_upload_quota.window_start = excluded.window_start
                                    THEN event_community_photo_upload_quota.attempts + 1 ELSE 1 END
                WHERE event_community_photo_upload_quota.window_start <> excluded.window_start
                    OR event_community_photo_upload_quota.attempts < 8
                """, Map.of("u", user));
        if (changed != 1) throw ApiException.tooMany("Too many photo attempts. Try again later.");
    }
}
