package za.vula.api.attendance;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import za.vula.api.common.ApiException;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.*;
import za.vula.api.repo.*;
import za.vula.api.security.AuthUser;
import za.vula.api.service.NotifyService;

/** Lost-phone entry with ID number + personal backup code. */
class IdEntryTest {
	static final String SECRET = "test-secret-test-secret-test-secret";
	static final String ID = "8001015009087"; // valid Luhn
	AttendanceRepo repo = mock(AttendanceRepo.class);
	TicketRepo tickets = mock(TicketRepo.class);
	EventRepo events = mock(EventRepo.class);
	UserRepo users = mock(UserRepo.class);
	NotifyService notify = mock(NotifyService.class);
	NamedParameterJdbcTemplate db = mock(NamedParameterJdbcTemplate.class);
	VulaProperties props = mock(VulaProperties.class);
	IdEntryService svc;
	Event event = new Event();
	Ticket ticket = new Ticket();
	User user = new User();
	Attendance[] stored = new Attendance[1];
	AuthUser crew;
	String code;

	@BeforeEach
	void setUp() {
		when(props.qr()).thenReturn(new VulaProperties.Qr(SECRET, 24, null));
		AttendanceService att = new AttendanceService(repo, mock(StudentProfileRepo.class), mock(StudentCardRepo.class), tickets, events,
				users, props, mock(SeriesService.class), mock(TicketTypeRepo.class));
		svc = new IdEntryService(users, tickets, events, att, notify, db, props);
		event.setId(UUID.randomUUID());
		event.setTitle("Open Day");
		event.setAttendanceRegister(true);
		user.setId(UUID.randomUUID());
		user.setFirstName("Thabo");
		ticket.setId(UUID.randomUUID());
		ticket.setEventId(event.getId());
		ticket.setUserId(user.getId());
		ticket.setStatus("valid");
		crew = new AuthUser(UUID.randomUUID(), "scanner", null, UUID.randomUUID(), event.getId(), "North");
		when(events.findById(event.getId())).thenReturn(Optional.of(event));
		when(tickets.findByEventIdAndUserId(event.getId(), user.getId())).thenReturn(List.of(ticket));
		when(users.findByIdDocHash(anyString())).thenAnswer(i -> i.getArgument(0).equals(user.getIdDocHash()) ? Optional.of(user) : Optional.empty());
		when(repo.findByEventIdAndUserIdAndSessionIdIsNull(any(), any())).thenAnswer(i -> Optional.ofNullable(stored[0]));
		when(repo.saveAndFlush(any())).thenAnswer(i -> stored[0] = i.getArgument(0));
		when(repo.save(any())).thenAnswer(i -> stored[0] = i.getArgument(0));
		code = (String) svc.saveId(user, new HashMap<>(Map.of("kind", "sa_id", "number", "800101 5009 087", "consent", true))).get("backupCode");
	}

	@Test
	void hashOnlyStorage() {
		assertNotNull(code);
		assertEquals("9087", user.getIdDocLast4());
		assertNotEquals(ID, user.getIdDocHash());
		assertFalse(user.getIdDocHash().contains(ID));
		assertFalse(user.getBackupCodeHash().contains(code));
		assertFalse(svc.status(user).toString().contains(ID));
		assertThrows(ApiException.class, () -> svc.saveId(new User(), new HashMap<>(Map.of("number", ID, "consent", false))));
		assertThrows(ApiException.class, () -> svc.saveId(new User(), new HashMap<>(Map.of("number", "8001015009088", "consent", true)))); // Luhn
	}

	@Test
	void successAdmitsLikeTicketScan() {
		Map<String, Object> r = svc.admit(crew, "sa_id", ID, code.toLowerCase());
		assertEquals(true, r.get("admitted"));
		assertEquals("used", ticket.getStatus());
		assertEquals(1, ticket.getScanCount());
		assertEquals("id_code", stored[0].getMethod());
		verify(notify).inApp(eq(user), eq("id_entry_used"), anyString());
		verify(db, atLeastOnce()).update(anyString(), argThat((org.springframework.jdbc.core.namedparam.SqlParameterSource p) ->
				"id_code_checkin".equals(p.getValue("act")) && !p.getValue("n").toString().contains(ID)));
	}

	@Test
	void duplicateEntryRefused() {
		svc.admit(crew, "sa_id", ID, code);
		Map<String, Object> r = svc.admit(crew, "sa_id", ID, code);
		assertEquals(false, r.get("admitted"));
		assertEquals(true, r.get("duplicate"));
		assertEquals(1, ticket.getScanCount());
	}

	@Test
	void wrongCodeRefused() {
		Map<String, Object> r = svc.admit(crew, "sa_id", ID, "ZZZZZZ".equals(code) ? "YYYYYY" : "ZZZZZZ");
		assertEquals(false, r.get("admitted"));
		assertEquals("valid", ticket.getStatus());
	}

	@Test
	void lockoutAfterFiveWrong() {
		String wrong = "ZZZZZZ".equals(code) ? "YYYYYY" : "ZZZZZZ";
		for (int i = 0; i < 5; i++) svc.admit(crew, "sa_id", ID, wrong);
		AuthUser other = new AuthUser(UUID.randomUUID(), "scanner", null, UUID.randomUUID(), event.getId(), "South");
		Map<String, Object> r = svc.admit(other, "sa_id", ID, code); // right code, but this ID is locked
		assertEquals(false, r.get("admitted"));
		assertTrue(r.get("message").toString().contains("Locked"));
		assertThrows(ApiException.class, () -> svc.admit(crew, "sa_id", "9001015009086", "AAAAAA")); // device locked too
		assertEquals("valid", ticket.getStatus());
	}

	@Test
	void noIdSaved() {
		svc.removeId(user);
		Map<String, Object> r = svc.admit(crew, "sa_id", ID, code);
		assertEquals(false, r.get("admitted"));
		assertTrue(r.get("message").toString().contains("No Azantix account"));
	}

	@Test
	void rules() {
		assertNull(IdEntryRules.normalise("sa_id", "123"));
		assertEquals("A1234567", IdEntryRules.normalise("passport", "a123 4567"));
		assertEquals(6, IdEntryRules.newCode().length());
	}
}
