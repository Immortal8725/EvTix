package za.vula.api.service;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.common.Util;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.Event;
import za.vula.api.domain.ScanLog;
import za.vula.api.domain.Staff;
import za.vula.api.domain.Ticket;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.PayoutRepo;
import za.vula.api.repo.ScanLogRepo;
import za.vula.api.repo.StaffRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.security.AuthUser;

@Service
public class ScanService {
	private final TicketRepo tickets;
	private final TicketTypeRepo types;
	private final EventRepo events;
	private final ScanLogRepo logs;
	private final StaffRepo staffRepo;
	private final OrderRepo orders;
	private final OrganizerRepo organizers;
	private final PayoutRepo payouts;
	private final VulaProperties props;
	private final AuthService auth;

	public ScanService(TicketRepo tickets, TicketTypeRepo types, EventRepo events, ScanLogRepo logs,
			StaffRepo staffRepo, OrderRepo orders, OrganizerRepo organizers, PayoutRepo payouts,
			VulaProperties props, AuthService auth) {
		this.tickets = tickets;
		this.types = types;
		this.events = events;
		this.logs = logs;
		this.staffRepo = staffRepo;
		this.orders = orders;
		this.organizers = organizers;
		this.payouts = payouts;
		this.props = props;
		this.auth = auth;
	}

	@Transactional
	public Map<String, Object> validate(AuthUser staff, String qrData, String gate, String method) {
		ParsedQr parsed = parse(qrData);
		Ticket ticket = tickets.findById(parsed.ticketId).orElse(null);
		if (ticket == null) {
			return reject(null, staff, gate, method, "Unknown ticket");
		}
		if (staff.eventId() != null && !staff.eventId().equals(ticket.getEventId())) {
			return reject(ticket, staff, gate, method, "Wrong event");
		}
		int current = Util.qrWindow(OffsetDateTime.now(), props.qr().windowHours());
		int prev = Math.floorMod(current - 1, 24 / Math.max(props.qr().windowHours(), 1));
		if (parsed.window != current && parsed.window != prev) {
			return reject(ticket, staff, gate, method, "Expired QR — ask the guest to refresh");
		}
		String expected = Util.hmacSha256(props.qr().hmacSecret(),
				ticket.getId() + "|" + ticket.getEventId() + "|" + ticket.getQrSeed() + "|" + parsed.window);
		if (!expected.equalsIgnoreCase(parsed.sig)
				&& !Util.hmacSha256(props.qr().hmacSecret(),
						ticket.getId() + "|" + ticket.getEventId() + "|" + ticket.getQrSeed() + "|" + current)
						.equalsIgnoreCase(parsed.sig)) {
			return reject(ticket, staff, gate, method, "Tampered QR");
		}
		if (!"valid".equals(ticket.getStatus()) && !"used".equals(ticket.getStatus())) {
			return reject(ticket, staff, gate, method, "Ticket not valid (" + ticket.getStatus() + ")");
		}
		boolean duplicate = ticket.getScanCount() > 0;
		ticket.setScanCount(ticket.getScanCount() + 1);
		ticket.setLastScannedAt(OffsetDateTime.now());
		ticket.setLastScannedGate(gate == null ? staff.gate() : gate);
		ticket.setStatus("used");
		tickets.save(ticket);
		log(ticket, staff, gate, method, duplicate ? "duplicate" : "valid", duplicate ? "Already scanned" : null);
		if (staff.staffId() != null) {
			staffRepo.findById(staff.staffId()).ifPresent(s -> {
				s.setScanCount(s.getScanCount() + 1);
				staffRepo.save(s);
			});
		}
		User holder = auth.require(ticket.getUserId());
		TicketType tt = types.findById(ticket.getTicketTypeId()).orElseThrow();
		Map<String, Object> res = new HashMap<>();
		res.put("valid", !duplicate);
		res.put("duplicate", duplicate);
		res.put("firstName", holder.getFirstName() == null ? "Guest" : holder.getFirstName());
		res.put("ticketType", tt.getName());
		res.put("scanCount", ticket.getScanCount());
		res.put("bookingReference", ticket.getBookingReference());
		res.put("message", duplicate ? "Already scanned" : "Welcome in");
		res.put("severity", duplicate ? "yellow" : "green");
		return res;
	}

	@Transactional
	public Map<String, Object> lookup(AuthUser staff, String q) {
		Ticket ticket = tickets.findByBookingReference(q.toUpperCase()).orElse(null);
		if (ticket == null) {
			User u = null;
			try {
				u = auth.require(staff.id());
			} catch (Exception ignored) {
			}
			ticket = tickets.findByEventId(staff.eventId()).stream()
					.filter(t -> q.replaceAll("\\s", "").equals(auth.require(t.getUserId()).getPhone()))
					.findFirst()
					.orElse(null);
		}
		if (ticket == null) {
			return Map.of("found", false);
		}
		if (staff.eventId() != null && !staff.eventId().equals(ticket.getEventId())) {
			return Map.of("found", false);
		}
		User holder = auth.require(ticket.getUserId());
		TicketType tt = types.findById(ticket.getTicketTypeId()).orElseThrow();
		return Map.of("found", true, "firstName", holder.getFirstName() == null ? "Guest" : holder.getFirstName(),
				"ticketType", tt.getName(), "status", ticket.getStatus(), "bookingReference", ticket.getBookingReference(),
				"ticketId", ticket.getId(), "scanCount", ticket.getScanCount());
	}

	public Map<String, Object> cache(UUID eventId) {
		List<Map<String, Object>> list = new ArrayList<>();
		for (Ticket t : tickets.findByEventIdAndStatus(eventId, "valid")) {
			User u = auth.require(t.getUserId());
			TicketType tt = types.findById(t.getTicketTypeId()).orElseThrow();
			list.add(Map.of(
					"ticketId", t.getId(),
					"qrSeed", t.getQrSeed(),
					"eventId", t.getEventId(),
					"firstName", u.getFirstName() == null ? "Guest" : u.getFirstName(),
					"ticketType", tt.getName(),
					"status", t.getStatus(),
					"scanCount", t.getScanCount(),
					"bookingReference", t.getBookingReference()));
		}
		for (Ticket t : tickets.findByEventIdAndStatus(eventId, "used")) {
			User u = auth.require(t.getUserId());
			TicketType tt = types.findById(t.getTicketTypeId()).orElseThrow();
			list.add(Map.of(
					"ticketId", t.getId(),
					"qrSeed", t.getQrSeed(),
					"eventId", t.getEventId(),
					"firstName", u.getFirstName() == null ? "Guest" : u.getFirstName(),
					"ticketType", tt.getName(),
					"status", t.getStatus(),
					"scanCount", t.getScanCount(),
					"bookingReference", t.getBookingReference()));
		}
		return Map.of("tickets", list, "hmacSecret", props.qr().hmacSecret(), "windowHours", props.qr().windowHours(),
				"downloadedAt", OffsetDateTime.now());
	}

	@Transactional
	public Map<String, Object> sync(AuthUser staff, List<Map<String, Object>> scans) {
		int n = 0;
		List<String> conflicts = new ArrayList<>();
		if (scans != null) {
			for (Map<String, Object> s : scans) {
				try {
					UUID tid = UUID.fromString(s.get("ticketId").toString());
					Ticket t = tickets.findById(tid).orElse(null);
					if (t == null) {
						conflicts.add(tid.toString());
						continue;
					}
					t.setScanCount(t.getScanCount() + 1);
					t.setStatus("used");
					t.setLastScannedAt(OffsetDateTime.now());
					tickets.save(t);
					log(t, staff, staff.gate(), "offline", "valid", null);
					n++;
				} catch (Exception e) {
					conflicts.add(String.valueOf(s.get("ticketId")));
				}
			}
		}
		return Map.of("synced", n, "conflicts", conflicts);
	}

	public Map<String, Object> live(UUID eventId) {
		Event e = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		long scanned = logs.countByEventIdAndResult(eventId, "valid")
				+ logs.countByEventIdAndResult(eventId, "duplicate");
		long sold = tickets.findByEventId(eventId).stream().filter(t -> !"refunded".equals(t.getStatus()) && !"cancelled".equals(t.getStatus())).count();
		List<Map<String, Object>> recent = new ArrayList<>();
		for (ScanLog l : logs.findByEventIdOrderByScannedAtDesc(eventId).stream().limit(25).toList()) {
			recent.add(Map.of("id", l.getId(), "result", l.getResult(), "gate", l.getGate() == null ? "" : l.getGate(),
					"reason", l.getInvalidReason() == null ? "" : l.getInvalidReason(), "at", l.getScannedAt()));
		}
		List<Map<String, Object>> staff = new ArrayList<>();
		for (Staff s : staffRepo.findByEventId(eventId)) {
			staff.add(Map.of("id", s.getId(), "phone", s.getPhone(), "gate", s.getGate() == null ? "" : s.getGate(),
					"role", s.getRole(), "scanCount", s.getScanCount(), "active", s.isActive()));
		}
		Map<String, Object> m = new HashMap<>();
		m.put("eventId", eventId);
		m.put("title", e.getTitle());
		m.put("scannedIn", scanned);
		m.put("sold", sold);
		m.put("capacity", e.getTotalCapacity());
		m.put("recent", recent);
		m.put("staff", staff);
		return m;
	}

	public Map<String, Object> organizerDashboard(User user) {
		var org = organizers.findByUserId(user.getId()).orElseThrow(() -> ApiException.forbidden("Not an organiser"));
		var evs = events.findByOrganizerIdOrderByStartDateTimeDesc(org.getId());
		int sold = 0;
		for (Event e : evs) {
			sold += types.findByEventIdOrderBySortOrderAsc(e.getId()).stream().mapToInt(TicketType::getQuantitySold).sum();
		}
		var pay = payouts.findByOrganizerIdOrderByCreatedAtDesc(org.getId());
		java.math.BigDecimal pending = pay.stream().filter(p -> "pending".equals(p.getStatus()))
				.map(p -> p.getAmount()).reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
		java.math.BigDecimal paid = pay.stream().filter(p -> "paid".equals(p.getStatus()))
				.map(p -> p.getAmount()).reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
		List<Map<String, Object>> eventCards = new ArrayList<>();
		for (Event e : evs) {
			int s = types.findByEventIdOrderBySortOrderAsc(e.getId()).stream().mapToInt(TicketType::getQuantitySold).sum();
			eventCards.add(Map.of("id", e.getId(), "title", e.getTitle(), "slug", e.getSlug(), "status", e.getStatus(),
					"startDateTime", e.getStartDateTime(), "sold", s, "capacity", e.getTotalCapacity(),
					"city", e.getCity()));
		}
		return Map.of("organizer", Map.of("id", org.getId(), "businessName", org.getBusinessName(), "status", org.getStatus(),
						"payoutPreference", org.getPayoutPreference()),
				"totalSold", sold, "pendingPayout", pending, "paidOut", paid, "events", eventCards, "payouts",
				pay.stream().limit(12).map(p -> Map.<String, Object>of("id", p.getId(), "amount", p.getAmount(),
						"status", p.getStatus(), "scheduledFor", p.getScheduledFor(),
						"eventId", p.getEventId())).toList());
	}

	private Map<String, Object> reject(Ticket ticket, AuthUser staff, String gate, String method, String reason) {
		if (ticket != null) {
			log(ticket, staff, gate, method, "invalid", reason);
		}
		return Map.of("valid", false, "duplicate", false, "message", reason, "severity", "red", "reason", reason);
	}

	private void log(Ticket ticket, AuthUser staff, String gate, String method, String result, String reason) {
		ScanLog l = new ScanLog();
		l.setTicketId(ticket.getId());
		l.setEventId(ticket.getEventId());
		l.setStaffId(staff.staffId());
		l.setGate(gate == null ? staff.gate() : gate);
		l.setScanMethod(method == null ? "qr" : method);
		l.setResult(result);
		l.setInvalidReason(reason);
		logs.save(l);
	}

	private ParsedQr parse(String qrData) {
		if (qrData == null || !qrData.startsWith("VULA1.")) {
			throw ApiException.bad("Not a Vula ticket");
		}
		int last = qrData.lastIndexOf('.');
		if (last < 7) throw ApiException.bad("Malformed QR");
		String sig = qrData.substring(last + 1);
		String data = qrData.substring(6, last);
		String[] parts = data.split("\\|");
		if (parts.length != 4) throw ApiException.bad("Malformed QR");
		return new ParsedQr(UUID.fromString(parts[0]), UUID.fromString(parts[1]), parts[2], Integer.parseInt(parts[3]), sig);
	}

	private record ParsedQr(UUID ticketId, UUID eventId, String seed, int window, String sig) {}
}
