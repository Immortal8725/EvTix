package za.vula.api.eventphoto;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.multipart.MultipartFile;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.User;
import za.vula.api.repo.AttendanceRepo;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.TicketRepo;

class EventPhotoDefenseTest {
    private final NamedParameterJdbcTemplate db = mock(NamedParameterJdbcTemplate.class);
    private final EventRepo events = mock(EventRepo.class);
    private final EventPhotoQuota quota = mock(EventPhotoQuota.class);
    private final TicketRepo tickets = mock(TicketRepo.class);
    private final AttendanceRepo attendance = mock(AttendanceRepo.class);
    private final OrganizerRepo organisers = mock(OrganizerRepo.class);
    private final EventPhotoService svc = new EventPhotoService(db, events, tickets, attendance, organisers, quota);

    @Test
    void restrictedEventIsDeniedBeforePhotoRowsOrPayloadAreRead() {
        Event event = seed();
        event.setStudentGated(true);
        event.setCampus("TUT");
        User up = new User();
        up.setId(UUID.randomUUID());
        up.setCampus("UP");
        up.setCampusVerified(true);
        ApiException feed = assertThrows(ApiException.class, () -> svc.feed(event.getId(), up));
        ApiException image = assertThrows(ApiException.class, () -> svc.image(event.getId(), UUID.randomUUID(), null));
        assertEquals(404, feed.getStatus().value());
        assertEquals(404, image.getStatus().value());
        verifyNoInteractions(db, quota, tickets, attendance, organisers);
    }

    @Test
    void nonParticipantDoesNotReadUploadBytesOrSpendQuota() {
        Event event = seed();
        User user = new User();
        user.setId(UUID.randomUUID());
        MultipartFile file = mock(MultipartFile.class);
        assertEquals(403, assertThrows(ApiException.class,
                () -> svc.create(event.getId(), user, file, "A walk", true)).getStatus().value());
        verifyNoInteractions(db, quota, file);
    }

    @Test
    void onlyStaffConfirmedOrUsedTicketEligibilityAndOnlyOwnerCanSeePending() {
        assertTrue(EventPhotoRules.staffConfirmed(true, "ticket", false));
        assertTrue(EventPhotoRules.staffConfirmed(true, "manual", false));
        assertFalse(EventPhotoRules.staffConfirmed(false, "venue_qr", false));
        assertFalse(EventPhotoRules.staffConfirmed(true, "nfc_tag", false));
        assertFalse(EventPhotoRules.staffConfirmed(true, "ticket", true));
        assertFalse(EventPhotoRules.canViewImage("pending", false, false));
        assertTrue(EventPhotoRules.canViewImage("pending", true, false));
        assertTrue(EventPhotoRules.canViewImage("pending", false, true));
        assertFalse(EventPhotoRules.canViewImage("removed", true, true));
        assertTrue(EventPhotoRules.canViewImage("published", false, false));
    }

    @Test
    void uploadedImageIsReencodedAsFreshBoundedJpeg() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(250, 300, BufferedImage.TYPE_3BYTE_BGR), "png", out);
        byte[] image = EventPhotoImage.reencode(out.toByteArray());
        assertEquals(0xFF, image[0] & 0xFF);
        assertEquals(0xD8, image[1] & 0xFF);
        assertTrue(image.length < EventPhotoRules.MAX_OUTPUT);
        assertThrows(ApiException.class, () -> EventPhotoImage.reencode(new byte[] {0x25, 0x50, 0x44, 0x46}));
        assertThrows(ApiException.class, () -> EventPhotoRules.plain("line\nbreak", false));
    }

    @Test
    void photoRouteRejectsOversizedAndUnknownLengthBeforeMultipartParsing() throws Exception {
        var filter = new EventPhotoUploadSizeFilter();
        var next = mock(jakarta.servlet.FilterChain.class);
        var request = new MockHttpServletRequest("POST", "/api/v1/events/" + UUID.randomUUID() + "/community-photos");
        var missing = new MockHttpServletResponse();
        filter.doFilter(request, missing, next);
        assertEquals(411, missing.getStatus());
        request.setContent(new byte[EventPhotoRules.MAX_INPUT + 16 * 1024 + 1]);
        var oversized = new MockHttpServletResponse();
        filter.doFilter(request, oversized, next);
        assertEquals(413, oversized.getStatus());
        verifyNoInteractions(next);
        request.setContent(new byte[128]);
        var accepted = new MockHttpServletResponse();
        filter.doFilter(request, accepted, next);
        verify(next).doFilter(request, accepted);
    }

    private Event seed() {
        Event event = new Event();
        event.setId(UUID.randomUUID());
        event.setStatus("published");
        event.setEndDateTime(OffsetDateTime.now().minusHours(1));
        when(events.findById(event.getId())).thenReturn(Optional.of(event));
        return event;
    }
}
