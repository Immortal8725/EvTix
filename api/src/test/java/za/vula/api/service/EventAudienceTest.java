package za.vula.api.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.util.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import za.vula.api.attendance.*;
import za.vula.api.campus.CampusAccess;
import za.vula.api.campus.CampusHubService;
import za.vula.api.common.HttpAccess;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import za.vula.api.common.ApiException;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.*;
import za.vula.api.repo.*;
import za.vula.api.security.AuthUser;

/** Everyone events never need student details; Students-only events need a verified student profile. */
class EventAudienceTest {
	StudentProfileRepo profiles = mock(StudentProfileRepo.class);
	TicketRepo tickets = mock(TicketRepo.class);
	EventRepo events = mock(EventRepo.class);
	UserRepo users = mock(UserRepo.class);
	AttendanceService svc;
	Event event = new Event();
	User user = new User();
	Ticket ticket = new Ticket();

	@BeforeEach
	void setUp() {
		VulaProperties props = mock(VulaProperties.class);
		when(props.qr()).thenReturn(new VulaProperties.Qr("test-secret-test-secret-test-secret", 24, null));
		svc = new AttendanceService(mock(AttendanceRepo.class), profiles, mock(StudentCardRepo.class), tickets, events, users,
				props, mock(SeriesService.class), mock(TicketTypeRepo.class));
		event.setId(UUID.randomUUID());
		event.setAttendanceRegister(true);
		user.setId(UUID.randomUUID());
		user.setFirstName("Thandi");
		user.setPhone("+27821234567");
		ticket.setId(UUID.randomUUID());
		ticket.setEventId(event.getId());
		ticket.setUserId(user.getId());
		ticket.setStatus("valid");
		ticket.setBookingReference("AZ123");
		when(events.findById(event.getId())).thenReturn(Optional.of(event));
		when(tickets.findByEventId(event.getId())).thenReturn(List.of(ticket));
		when(users.findAllById(any())).thenReturn(List.of(user));
	}

	private CommerceService commerce() {
		CommerceService c = mock(CommerceService.class, withSettings().defaultAnswer(CALLS_REAL_METHODS));
		ReflectionTestUtils.setField(c, "studentProfiles", profiles);
		return c;
	}

	@Test
	void everyoneEventNeedsNoStudentProfile() {
		// Plain Azantix account: no student profile, not campus verified.
		assertDoesNotThrow(() -> commerce().requireStudentProfile(user, event));
		verifyNoInteractions(profiles);
		assertNull(AttendanceRules.studentBlock(false, false, null, false));
	}

	@Test
	void everyoneRegisterShowsPhoneAndCsvHasNoStudentColumns() {
		Map<String, Object> l = svc.list(event);
		@SuppressWarnings("unchecked")
		Map<String, Object> row = ((List<Map<String, Object>>) l.get("rows")).get(0);
		assertEquals("+27821234567", row.get("phone"));
		assertFalse(row.containsKey("studentNumber"));
		assertFalse(row.containsKey("institution"));
		String csv = svc.csv(event, null, false);
		assertTrue(csv.startsWith("Name,Phone,Booking ref,"));
		assertFalse(csv.contains("Student number"));
		assertFalse(csv.contains("Institution"));
		verifyNoInteractions(profiles);
	}

	@Test
	void studentCardsOnlyAtStudentsOnlyEvents() {
		AuthUser crew = new AuthUser(UUID.randomUUID(), "scanner", null, UUID.randomUUID(), event.getId(), "A");
		ApiException e = assertThrows(ApiException.class, () -> svc.cardScan(crew, "12345678", "barcode", null, null));
		assertTrue(e.getMessage().contains("Students-only"));
		assertThrows(ApiException.class, () -> svc.linkCard(crew, "12345678", "barcode", "20201234"));
	}

	@Test
	void studentsOnlyEventNeedsVerifiedStudentProfile() {
		event.setStudentGated(true);
		CommerceService c = commerce();
		// No verification, no profile: refused.
		ApiException e = assertThrows(ApiException.class, () -> c.requireStudentProfile(user, event));
		assertTrue(e.getMessage().contains("students only"));
		// Verified uni email but no student number: refused.
		user.setCampusVerified(true);
		user.setCampus("University of Pretoria");
		user.setCampusEmail("t@tuks.co.za");
		StudentProfile p = new StudentProfile();
		p.setUserId(user.getId());
		p.setUniEmail("t@tuks.co.za");
		when(profiles.findById(user.getId())).thenReturn(Optional.of(p));
		assertThrows(ApiException.class, () -> c.requireStudentProfile(user, event));
		// Complete verified profile: allowed.
		p.setStudentNumber("u20201234");
		assertDoesNotThrow(() -> c.requireStudentProfile(user, event));
	}

	@Test
	void campusDiscoveryRequiresTheVerifiedInstitutionButGeneralDiscoveryDoesNot() {
		assertFalse(HttpAccess.openGet("/api/v1/campus/hub/tut"));
		assertTrue(CampusAccess.allowsDiscovery("mine", true, "TUT"));
		assertTrue(CampusAccess.allowsDiscovery(" TUT ", true, "tut"));
		assertFalse(CampusAccess.allowsDiscovery("UP", true, "TUT"));
		assertFalse(CampusAccess.allowsDiscovery("UP", false, "UP"));
		assertFalse(CampusAccess.allowsDiscovery("mine", true, ""));
		assertTrue(CampusAccess.belongsTo("Wits, TUT", "tut"));
		assertFalse(CampusAccess.belongsTo("UP", "TUT"));
		assertFalse(CampusAccess.belongsTo("", "TUT"));
		assertTrue(CampusAccess.visible(false, "UP", false, null));
	}

	@Test
	void campusHubDeniesOtherUniversityBeforeReadingAnyRecords() {
		var db = mock(NamedParameterJdbcTemplate.class);
		var hub = new CampusHubService(db);
		user.setCampus("TUT");
		user.setCampusVerified(true);
		assertThrows(ApiException.class, () -> hub.hub("up", user));
		assertThrows(ApiException.class, () -> hub.hub("tut", null));
		verifyNoInteractions(db);
	}

	@Test
	void bookingAudienceUsesVerificationAndCampusBeforeStudentProfile() {
		event.setCampus("UP");
		event.setStudentGated(true);
		user.setCampus("TUT");
		user.setCampusVerified(true);
		assertThrows(ApiException.class, () -> CommerceService.requireCampusAudience(user, event));
		assertThrows(ApiException.class, () -> CommerceService.requireCampusAudience(null, event));
		event.setCampus("TUT");
		assertDoesNotThrow(() -> CommerceService.requireCampusAudience(user, event));
		event.setCampus("UP");
		event.setStudentGated(false);
		assertDoesNotThrow(() -> CommerceService.requireCampusAudience(user, event));
	}

	@Test
	void studentsOnlyInstitutions() {
		assertTrue(CampusAccess.visible(true, "", true, "Wits"));
		assertFalse(CampusAccess.visible(true, "", false, null));
		assertTrue(CampusAccess.visible(true, "University of Pretoria, Wits", true, "wits"));
		assertFalse(CampusAccess.visible(true, "University of Pretoria", true, "Wits"));
		assertTrue(CampusAccess.visible(false, null, false, null));
		assertEquals(List.of("0821234567", "+27821234567", "27821234567"), AttendanceRules.phoneForms("082 123 4567"));
	}
}
