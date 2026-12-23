package za.vula.api.eventphoto;

import java.util.Set;
import za.vula.api.campus.CampusAccess;
import za.vula.api.common.ApiException;

public final class EventPhotoRules {
    static final int MAX_INPUT = 2 * 1024 * 1024;
    static final int MAX_OUTPUT = 1024 * 1024;
    static final long MAX_PIXELS = 12_000_000;
    static final int MAX_POSTS_PER_PERSON = 3;
    static final int MAX_POSTS_PER_EVENT = 80;
    private static final Set<String> STAFF_METHODS = Set.of("ticket", "card", "manual");

    private EventPhotoRules() {}

    static boolean visible(boolean eventPublished, boolean restricted, String campus, boolean verified, String viewerCampus) {
        return eventPublished && CampusAccess.visible(restricted, campus, verified, viewerCampus);
    }

    static boolean staffConfirmed(boolean staffIdentified, String method, boolean flagged) {
        return staffIdentified && !flagged && method != null && STAFF_METHODS.contains(method);
    }

    static boolean canViewImage(String status, boolean owner, boolean eventModerator) {
        return "published".equals(status) || ("pending".equals(status) && (owner || eventModerator));
    }

    static String plain(String value, boolean required) {
        String clean = value == null ? "" : value.strip();
        if (required && clean.isEmpty()) throw ApiException.bad("Add a short explanation");
        if (clean.length() > 220) throw ApiException.bad("Keep this to 220 characters or fewer");
        if (clean.codePoints().anyMatch(Character::isISOControl)) throw ApiException.bad("Use one line of plain text");
        return clean;
    }
}
