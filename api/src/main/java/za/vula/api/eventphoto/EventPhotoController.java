package za.vula.api.eventphoto;

import java.util.Map;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1/events/{eventId}/community-photos")
public class EventPhotoController {
    private final EventPhotoService photos;
    private final AuthService auth;

    public EventPhotoController(EventPhotoService photos, AuthService auth) {
        this.photos = photos;
        this.auth = auth;
    }

    private User viewer() {
        // An event PIN or scanner/staff session is not a buyer session.
        return AuthUser.optional().filter(u -> u.staffId() == null).map(u -> auth.require(u.id())).orElse(null);
    }

    private User actor() {
        User user = viewer();
        if (user == null) throw ApiException.unauthorized("Sign in with your own Azantix account");
        return user;
    }

    private static ResponseEntity<Map<String, Object>> privateBody(Map<String, Object> body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).varyBy("Authorization").body(body);
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> feed(@PathVariable UUID eventId) {
        return privateBody(photos.feed(eventId, viewer()));
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> post(@PathVariable UUID eventId,
            @RequestParam("file") MultipartFile file, @RequestParam(required = false) String caption,
            @RequestParam(defaultValue = "false") boolean consent) {
        return privateBody(photos.create(eventId, actor(), file, caption, consent));
    }

    @GetMapping("/{photoId}/image")
    public ResponseEntity<byte[]> image(@PathVariable UUID eventId, @PathVariable UUID photoId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).varyBy("Authorization")
                .contentType(MediaType.IMAGE_JPEG).header("X-Content-Type-Options", "nosniff")
                .body(photos.image(eventId, photoId, viewer()));
    }

    @PostMapping("/{photoId}/report")
    public ResponseEntity<Map<String, Object>> report(@PathVariable UUID eventId, @PathVariable UUID photoId,
            @RequestBody Map<String, Object> body) {
        return privateBody(photos.report(eventId, photoId, actor(), text(body.get("reason"))));
    }

    @DeleteMapping("/{photoId}")
    public ResponseEntity<Void> remove(@PathVariable UUID eventId, @PathVariable UUID photoId) {
        photos.removeOwn(eventId, photoId, actor());
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @GetMapping("/review")
    public ResponseEntity<Map<String, Object>> review(@PathVariable UUID eventId) {
        return privateBody(photos.review(eventId, actor()));
    }

    @PostMapping("/{photoId}/moderate")
    public ResponseEntity<Map<String, Object>> moderate(@PathVariable UUID eventId, @PathVariable UUID photoId,
            @RequestBody Map<String, Object> body) {
        return privateBody(photos.moderate(eventId, photoId, actor(), text(body.get("action")), text(body.get("reason"))));
    }

    private static String text(Object value) {
        if (value == null) return null;
        if (!(value instanceof String s)) throw ApiException.bad("Use plain text");
        return s;
    }
}
