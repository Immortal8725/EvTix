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
import za.vula.api.common.GateSyncRules;
import za.vula.api.common.QrKeys;
import za.vula.api.common.Util;
import za.vula.api.organiser.ResaleCode;
import za.vula.api.organiser.SealRules;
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
import za.vula.api.repo.RevokedQrRepo;
import za.vula.api.repo.ScanLogRepo;
import za.vula.api.repo.StaffRepo;
import za.vula.api.repo.TicketRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.events.DomainEvents;
import za.vula.api.security.AccessPolicy;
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
	private final DomainEvents domainEvents;
	private final RevokedQrRepo revokedSeeds;
	private za.vula.api.attendance.AttendanceService attendance;

	/** Optional so unit tests that build ScanService by hand keep working. */
	@org.springframework.beans.factory.annotation.Autowired(required = false)
	void setAttendance(za.vula.api.attendance.AttendanceService attendance) {
		this.attendance = attendance;
	}

	public ScanService(TicketRepo tickets, TicketTypeRepo types, EventRepo events, ScanLogRepo logs,
			StaffRepo staffRepo, OrderRepo orders, OrganizerRepo organizers, PayoutRepo payouts,
			VulaProperties props, AuthService auth, DomainEvents domainEvents, RevokedQrRepo revokedSeeds) {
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
		this.domainEvents = domainEvents;
		this.revokedSeeds = revokedSeeds;
	}

	@Transactional
	public Map<String, Object> validate(AuthUser staff, String qrData, String gate, String method) {
		AccessPolicy.requireGateSession(staff);
		ParsedQr parsed = parse(qrData);
		Ticket ticket = tickets.findById(parsed.ticketId).orElse(null);
		if (ticket == null) {
			return reject(null, staff, gate, method, "Unknown ticket");
		}
		if (!AccessPolicy.assignedTo(staff, ticket.getEventId())) {
			return reject(ticket, staff, gate, method, "Wrong event");
		}
		if (!parsed.rotating() && ticket.isRotatingQr()) {
			return reject(ticket, staff, gate, method, "Old code or screenshot — ask the guest to open the ticket in the app");
		}
		// A rotating code carries no seed; its signature is checked against the live seed below, so an old holder's code fails.
		String seed = parsed.rotating() ? ticket.getQrSeed() : parsed.seed();
		boolean revoked = !parsed.rotating() && revokedSeeds.existsByTicketIdAndQrSeed(ticket.getId(), seed);
		ResaleCode.Decision resale = ResaleCode.gate(ticket.getStatus(), seed, ticket.getQrSeed(), revoked);
		if (!resale.allowed()) {
			return reject(ticket, staff, gate, method, resale.message());
		}
		Event event = events.findById(ticket.getEventId()).orElseThrow();
		OffsetDateTime unseals = SealRules.effective(ticket.getUnsealsAt(), event.getStartDateTime(), event.getSealHoursBefore());
		SealRules.Decision seal = SealRules.gate(unseals, OffsetDateTime.now());
		if (!seal.allowed()) {
			return reject(ticket, staff, gate, method, seal.message());
		}
		if (parsed.rotating()) {
			long drift = Math.abs(parsed.step() - QrKeys.step(java.time.Instant.now()));
			if (drift > QrKeys.SKEW_STEPS) {
				return reject(ticket, staff, gate, method, "Expired code (screenshot?) — ask the guest to open the live ticket");
			}
		} else {
			int current = Util.qrWindow(OffsetDateTime.now(), props.qr().windowHours());
			int prev = Math.floorMod(current - 1, 24 / Math.max(props.qr().windowHours(), 1));
			if (parsed.window != current && parsed.window != prev) {
				return reject(ticket, staff, gate, method, "Expired QR — ask the guest to refresh");
			}
		}
		if (!signatureOk(parsed, ticket)) {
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
		if (attendance != null && event.isAttendanceRegister()) {
			var mark = attendance.fromTicketScan(ticket, event, staff.staffId(), ticket.getLastScannedAt(), null);
			// A series pass is scanned every session: "already scanned" means already in THIS session.
			if (mark != null && za.vula.api.attendance.SeriesService.isSeries(event))
				duplicate = za.vula.api.attendance.AttendanceRules.gateDuplicate(mark.marked(), mark.row().getMethod());
		}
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
		res.put("seatLabel", ticket.getSeatLabel() == null ? "" : ticket.getSeatLabel());
		res.put("scanCount", ticket.getScanCount());
		res.put("bookingReference", ticket.getBookingReference());
		res.put("message", duplicate ? "Already scanned" : "Welcome in");
		res.put("severity", duplicate ? "yellow" : "green");
		domainEvents.emit(DomainEvents.GATE_SCANNED, Map.of(
				"eventId", ticket.getEventId().toString(),
				"ticketId", ticket.getId().toString(),
				"gate", gate == null ? "Main" : gate,
				"result", duplicate ? "duplicate" : "valid",
				"method", method == null ? "qr" : method));
		return res;
	}

	@Transactional
	public Map<String, Object> validateNfc(AuthUser staff, String nfcUid, String gate) {
		AccessPolicy.requireGateStaff(staff);
		if (nfcUid == null || nfcUid.isBlank()) {
			throw ApiException.bad("Tap a wristband");
		}
		Ticket ticket = tickets.findByNfcUid(nfcUid.trim()).orElse(null);
		if (ticket == null) {
			return Map.of("valid", false, "duplicate", false, "message", "Unknown wristband", "severity", "red");
		}
		String qr;
		if (ticket.isRotatingQr()) {
			String key = QrKeys.ticketKey(props.qr().hmacSecret(), ticket.getEventId().toString(), ticket.getId().toString(), ticket.getQrSeed());
			qr = QrKeys.rotatingPayload(key, ticket.getId().toString(), ticket.getEventId().toString(), QrKeys.step(java.time.Instant.now()));
		} else {
			int window = Util.qrWindow(OffsetDateTime.now(), props.qr().windowHours());
			qr = Util.qrPayload(ticket.getId().toString(), ticket.getEventId().toString(), ticket.getQrSeed(), window,
					props.qr().hmacSecret());
		}
		return validate(staff, qr, gate, "nfc");
	}

	@Transactional
	public Map<String, Object> lookup(AuthUser staff, String q) {
		AccessPolicy.requireGateSession(staff);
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
		if (!AccessPolicy.assignedTo(staff, ticket.getEventId())) {
			return Map.of("found", false);
		}
		User holder = auth.require(ticket.getUserId());
		TicketType tt = types.findById(ticket.getTicketTypeId()).orElseThrow();
		return Map.of("found", true, "firstName", holder.getFirstName() == null ? "Guest" : holder.getFirstName(),
				"ticketType", tt.getName(), "status", ticket.getStatus(), "bookingReference", ticket.getBookingReference(),
				"ticketId", ticket.getId(), "scanCount", ticket.getScanCount(),
				"seatLabel", ticket.getSeatLabel() == null ? "" : ticket.getSeatLabel());
	}

	public Map<String, Object> cache(AuthUser staff, UUID eventId) {
		AccessPolicy.requireScanCache(staff, eventId);
		Event event = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		List<Ticket> all = new ArrayList<>(tickets.findByEventIdAndStatus(eventId, "valid"));
		all.addAll(tickets.findByEventIdAndStatus(eventId, "used"));
		// Holders and ticket types in two batch queries, not two per ticket (N+1 on the door cache download).
		java.util.Set<UUID> userIds = new java.util.HashSet<>();
		java.util.Set<UUID> typeIds = new java.util.HashSet<>();
		for (Ticket t : all) {
			userIds.add(t.getUserId());
			typeIds.add(t.getTicketTypeId());
		}
		Map<UUID, User> userById = new HashMap<>();
		Map<UUID, TicketType> typeById = new HashMap<>();
		if (!all.isEmpty()) {
			for (User u : auth.findAllById(userIds)) userById.put(u.getId(), u);
			for (TicketType tt : types.findAllById(typeIds)) typeById.put(tt.getId(), tt);
		}
		List<Map<String, Object>> list = new ArrayList<>(all.size());
		for (Ticket t : all) {
			list.add(cacheRow(t, event, userById, typeById));
		}
		// Only this event's derived key leaves the server, never the master QR_HMAC_SECRET.
		return Map.of("tickets", list, "eventKey", QrKeys.eventKey(props.qr().hmacSecret(), eventId),
				"keyVersion", "VULA2", "windowHours", props.qr().windowHours(), "downloadedAt", OffsetDateTime.now(),
				"rotateSeconds", QrKeys.STEP_SECONDS, "skewSteps", QrKeys.SKEW_STEPS, "serverTime", java.time.Instant.now().toString());
	}

	@Transactional
	public Map<String, Object> sync(AuthUser staff, List<Map<String, Object>> scans) {
		AccessPolicy.requireGateSession(staff);
		SyncResult r = applyOfflineScans(staff, scans, "offline");
		return Map.of("synced", r.admitted, "conflicts", r.conflictIds, "reentries", r.reentries,
				"rejected", r.rejected, "strategy", "first-admit-wins");
	}

	@Transactional
	public Map<String, Object> meshPush(AuthUser staff, List<Map<String, Object>> scans) {
		AccessPolicy.requireGateSession(staff);
		SyncResult r = applyOfflineScans(staff, scans, "mesh");
		return Map.of("applied", r.admitted, "skipped", r.reentries.size(), "conflicts", r.conflictIds,
				"reentries", r.reentries, "rejected", r.rejected, "strategy", "first-admit-wins");
	}

	private static final class SyncResult {
		int admitted;
		final List<String> conflictIds = new ArrayList<>();
		final List<Map<String, Object>> reentries = new ArrayList<>();
		final List<Map<String, Object>> rejected = new ArrayList<>();
	}

	/** Oldest scan first, so within one upload the earliest admit wins too. */
	private SyncResult applyOfflineScans(AuthUser staff, List<Map<String, Object>> scans, String method) {
		SyncResult out = new SyncResult();
		if (scans == null) {
			return out;
		}
		OffsetDateTime received = OffsetDateTime.now();
		List<Map<String, Object>> ordered = new ArrayList<>(scans);
		ordered.removeIf(java.util.Objects::isNull);
		ordered.sort(java.util.Comparator.comparing(s -> GateSyncRules.effectiveTime(scanTime(s), received)));
		Map<UUID, Event> eventCache = new HashMap<>();
		for (Map<String, Object> s : ordered) {
			String raw = String.valueOf(s.get("ticketId"));
			UUID tid;
			try {
				tid = UUID.fromString(raw);
			} catch (Exception e) {
				out.conflictIds.add(raw);
				out.rejected.add(Map.of("ticketId", raw, "reason", "Unknown ticket"));
				continue;
			}
			Ticket t = tickets.findById(tid).orElse(null);
			if (t == null || !AccessPolicy.assignedTo(staff, t.getEventId())) {
				out.conflictIds.add(raw);
				out.rejected.add(Map.of("ticketId", raw, "reason", t == null ? "Unknown ticket" : "Wrong event"));
				continue;
			}
			if (!"valid".equals(t.getStatus()) && !"used".equals(t.getStatus())) {
				out.conflictIds.add(raw);
				out.rejected.add(Map.of("ticketId", raw, "reason", "Ticket not valid (" + t.getStatus() + ")"));
				continue;
			}
			String gate = s.get("gate") == null || s.get("gate").toString().isBlank() ? staff.gate() : s.get("gate").toString();
			OffsetDateTime at = GateSyncRules.effectiveTime(scanTime(s), received);
			boolean already = t.getScanCount() > 0;
			if (GateSyncRules.decide(already) == GateSyncRules.Outcome.ADMIT) {
				t.setScanCount(1);
				t.setStatus("used");
				t.setLastScannedAt(at);
				t.setLastScannedGate(gate);
				tickets.save(t);
				logAt(t, staff, gate, method, "valid", null, at, s.get("deviceId"));
				if (attendance != null) {
					// Offline scans keep their device time on the register; the unique (event, student) row dedupes replays.
					Event ev = eventCache.computeIfAbsent(t.getEventId(), id -> events.findById(id).orElse(null));
					attendance.fromTicketScan(t, ev, staff.staffId(), at, s.get("clientId") == null ? null : s.get("clientId").toString());
				}
				domainEvents.emit(DomainEvents.GATE_SCANNED, Map.of("eventId", t.getEventId().toString(),
						"ticketId", t.getId().toString(), "gate", gate == null ? "Main" : gate, "result", "valid", "method", method));
				out.admitted++;
				continue;
			}
			if (attendance != null) {
				Event ev = eventCache.computeIfAbsent(t.getEventId(), id -> events.findById(id).orElse(null));
				if (za.vula.api.attendance.SeriesService.isSeries(ev) && ev.isAttendanceRegister()) {
					// Series pass: a later session's scan is a fresh admit, not a re-entry alert.
					var mark = attendance.fromTicketScan(t, ev, staff.staffId(), at, s.get("clientId") == null ? null : s.get("clientId").toString());
					if (mark != null && !za.vula.api.attendance.AttendanceRules.gateDuplicate(mark.marked(), mark.row().getMethod())) {
						logAt(t, staff, gate, method, "valid", null, at, s.get("deviceId"));
						out.admitted++;
						continue;
					}
				}
			}
			ScanLog first = logs.findFirstByTicketIdAndResultOrderByScannedAtAsc(t.getId(), "valid").orElse(null);
			String firstGate = first != null ? first.getGate() : t.getLastScannedGate();
			OffsetDateTime firstAt = first != null ? first.getScannedAt() : t.getLastScannedAt();
			boolean incomingLater = GateSyncRules.incomingIsLater(firstAt, at);
			String earlyGate = incomingLater ? firstGate : gate;
			String lateGate = incomingLater ? gate : firstGate;
			String message = GateSyncRules.alertMessage(earlyGate, lateGate);
			t.setScanCount(t.getScanCount() + 1);
			tickets.save(t);
			logAt(t, staff, gate, method, "duplicate", message, at, s.get("deviceId"));
			domainEvents.emit(DomainEvents.GATE_SCANNED, Map.of("eventId", t.getEventId().toString(),
					"ticketId", t.getId().toString(), "gate", gate == null ? "Main" : gate, "result", "reentry", "method", method));
			User holder = auth.require(t.getUserId());
			Map<String, Object> alert = new HashMap<>();
			alert.put("ticketId", t.getId().toString());
			alert.put("bookingReference", t.getBookingReference());
			alert.put("firstName", holder.getFirstName() == null ? "Guest" : holder.getFirstName());
			alert.put("firstGate", earlyGate == null ? "" : earlyGate);
			alert.put("firstAt", incomingLater ? (firstAt == null ? "" : firstAt.toString()) : at.toString());
			alert.put("laterGate", lateGate == null ? "" : lateGate);
			alert.put("laterAt", incomingLater ? at.toString() : (firstAt == null ? "" : firstAt.toString()));
			alert.put("scanCount", t.getScanCount());
			alert.put("message", message);
			out.reentries.add(alert);
			out.conflictIds.add(t.getId().toString());
		}
		return out;
	}

	/** Device scan time: ISO "scannedAt"/"at", or "time" in epoch milliseconds (the web scanner). */
	static OffsetDateTime scanTime(Map<String, Object> s) {
		Object v = s.get("scannedAt") != null ? s.get("scannedAt") : s.get("at");
		try {
			if (v != null) {
				return OffsetDateTime.parse(v.toString());
			}
			Object ms = s.get("time");
			if (ms != null) {
				return OffsetDateTime.ofInstant(java.time.Instant.ofEpochMilli(Long.parseLong(ms.toString().split("\\.")[0])), java.time.ZoneOffset.UTC);
			}
		} catch (Exception ignored) {
			// fall through: the server's receive time is used instead
		}
		return null;
	}

	private void logAt(Ticket ticket, AuthUser staff, String gate, String method, String result, String reason,
			OffsetDateTime at, Object deviceId) {
		ScanLog l = new ScanLog();
		l.setTicketId(ticket.getId());
		l.setEventId(ticket.getEventId());
		l.setStaffId(staff.staffId());
		l.setGate(gate == null ? staff.gate() : gate);
		l.setScanMethod(method);
		l.setResult(result);
		l.setInvalidReason(reason);
		l.setScannedAt(at);
		if (deviceId != null) {
			l.setDeviceId(deviceId.toString());
		}
		logs.save(l);
	}

	@Transactional(readOnly = true)
	public Map<String, Object> live(UUID eventId) {
		Event e = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event not found"));
		long scanned = logs.countByEventIdAndResult(eventId, "valid")
				+ logs.countByEventIdAndResult(eventId, "duplicate");
		long sold = tickets.findByEventId(eventId).stream().filter(t -> !"refunded".equals(t.getStatus()) && !"cancelled".equals(t.getStatus()) && !"transferred".equals(t.getStatus())).count();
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
		Map<String, int[]> layout = new HashMap<>();
		layout.put("Main", new int[] { 50, 82 });
		layout.put("VIP", new int[] { 78, 28 });
		layout.put("Side", new int[] { 18, 48 });
		layout.put("Street", new int[] { 50, 12 });
		Map<String, Integer> gateCounts = new HashMap<>();
		OffsetDateTime since = OffsetDateTime.now().minusHours(4);
		List<ScanLog> recentLogs = logs.findByEventIdAndScannedAtAfterOrderByScannedAtAsc(eventId, since);
		int[] buckets = new int[16];
		Map<String, int[]> gateBuckets = new HashMap<>();
		for (String g : layout.keySet()) {
			gateBuckets.put(g, new int[16]);
		}
		for (ScanLog l : recentLogs) {
			if (!"valid".equals(l.getResult()) && !"duplicate".equals(l.getResult())) {
				continue;
			}
			String gate = l.getGate() == null || l.getGate().isBlank() ? "Main" : l.getGate();
			gateCounts.merge(gate, 1, Integer::sum);
			long mins = java.time.Duration.between(since, l.getScannedAt()).toMinutes();
			int idx = (int) Math.min(15, Math.max(0, mins / 15));
			buckets[idx]++;
			gateBuckets.computeIfAbsent(gate, k -> new int[16])[idx]++;
			layout.putIfAbsent(gate, new int[] { 40 + (gate.hashCode() % 40), 40 });
		}
		List<Map<String, Object>> heat = new ArrayList<>();
		for (Map.Entry<String, int[]> pos : layout.entrySet()) {
			Map<String, Object> g = new HashMap<>();
			g.put("name", pos.getKey());
			g.put("x", pos.getValue()[0]);
			g.put("y", pos.getValue()[1]);
			g.put("scans", gateCounts.getOrDefault(pos.getKey(), 0));
			heat.add(g);
		}
		List<Map<String, Object>> timeline = new ArrayList<>();
		for (int i = 0; i < 16; i++) {
			timeline.add(Map.of("offsetMinutes", i * 15, "scans", buckets[i]));
		}
		Map<String, Object> m = new HashMap<>();
		m.put("eventId", eventId);
		m.put("title", e.getTitle());
		m.put("scannedIn", scanned);
		m.put("sold", sold);
		m.put("capacity", e.getTotalCapacity());
		m.put("recent", recent);
		m.put("staff", staff);
		m.put("heatmap", heat);
		m.put("timeline", timeline);
		m.put("occupancyPercent", sold == 0 ? 0 : Math.round(scanned * 100.0 / sold));
		return m;
	}

	public Map<String, Object> organizerDashboard(User user) {
		var org = organizers.findByUserId(user.getId()).orElseThrow(() -> ApiException.forbidden("Not an organiser"));
		var evs = events.findByOrganizerIdOrderByStartDateTimeDesc(org.getId());
		// Sold per event from one ticket-type query for all events (was two queries per event).
		Map<UUID, Integer> soldByEvent = new HashMap<>();
		if (!evs.isEmpty()) {
			for (TicketType tt : types.findByEventIdIn(evs.stream().map(Event::getId).toList())) {
				soldByEvent.merge(tt.getEventId(), tt.getQuantitySold(), Integer::sum);
			}
		}
		int sold = 0;
		for (Event e : evs) {
			sold += soldByEvent.getOrDefault(e.getId(), 0);
		}
		var pay = payouts.findByOrganizerIdOrderByCreatedAtDesc(org.getId());
		java.math.BigDecimal pending = pay.stream().filter(p -> "pending".equals(p.getStatus()))
				.map(p -> p.getAmount()).reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
		java.math.BigDecimal paid = pay.stream().filter(p -> "paid".equals(p.getStatus()))
				.map(p -> p.getAmount()).reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
		List<Map<String, Object>> eventCards = new ArrayList<>();
		for (Event e : evs) {
			int s = soldByEvent.getOrDefault(e.getId(), 0);
			eventCards.add(Map.of("id", e.getId(), "title", e.getTitle(), "slug", e.getSlug(), "status", e.getStatus(),
					"startDateTime", e.getStartDateTime(), "sold", s, "capacity", e.getTotalCapacity(),
					"city", e.getCity(), "bannerImageUrl", e.getBannerImageUrl() == null ? "" : e.getBannerImageUrl()));
		}
		return Map.of("organizer", Map.of("id", org.getId(), "businessName", org.getBusinessName(), "status", org.getStatus(),
						"payoutPreference", org.getPayoutPreference()),
				"totalSold", sold, "pendingPayout", pending, "paidOut", paid, "events", eventCards, "payouts",
				pay.stream().limit(12).map(p -> Map.<String, Object>of("id", p.getId(), "amount", p.getAmount(),
						"status", p.getStatus(), "scheduledFor", p.getScheduledFor(),
						"eventId", p.getEventId())).toList());
	}

	private Map<String, Object> cacheRow(Ticket t, Event event, Map<UUID, User> userById, Map<UUID, TicketType> typeById) {
		User u = userById.get(t.getUserId());
		if (u == null) u = auth.require(t.getUserId());
		TicketType tt = typeById.get(t.getTicketTypeId());
		if (tt == null) tt = types.findById(t.getTicketTypeId()).orElseThrow();
		OffsetDateTime unseals = SealRules.effective(t.getUnsealsAt(), event.getStartDateTime(), event.getSealHoursBefore());
		Map<String, Object> row = new HashMap<>();
		row.put("ticketId", t.getId());
		row.put("qrSeed", t.getQrSeed());
		row.put("rotatingQr", t.isRotatingQr());
		row.put("eventId", t.getEventId());
		row.put("nfcUid", t.getNfcUid() == null ? "" : t.getNfcUid());
		row.put("firstName", u.getFirstName() == null ? "Guest" : u.getFirstName());
		row.put("ticketType", tt.getName());
		row.put("seatLabel", t.getSeatLabel() == null ? "" : t.getSeatLabel());
		row.put("status", t.getStatus());
		row.put("scanCount", t.getScanCount());
		row.put("bookingReference", t.getBookingReference());
		row.put("unsealsAt", unseals == null ? "" : unseals.toString());
		return row;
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

	/**
	 * The signature must match the ticket's stored seed, its real event and the window in the QR.
	 * VULA2 uses the per-event key. VULA1 (master-key) codes only pass while QR_LEGACY_ACCEPT_UNTIL is in the future.
	 */
	private boolean signatureOk(ParsedQr parsed, Ticket ticket) {
		if (parsed.rotating()) {
			return QrKeys.verifyRotating(props.qr().hmacSecret(), ticket.getEventId(), ticket.getId(), ticket.getQrSeed(),
					parsed.step(), parsed.sig(), java.time.Instant.now());
		}
		String data = QrKeys.data(ticket.getId().toString(), ticket.getEventId().toString(), ticket.getQrSeed(), parsed.window);
		if (parsed.legacy) {
			return QrKeys.legacyAccepted(props.qr().legacyAcceptUntil(), java.time.Instant.now())
					&& QrKeys.verifyLegacy(props.qr().hmacSecret(), data, parsed.sig);
		}
		return QrKeys.verifyEvent(props.qr().hmacSecret(), ticket.getEventId(), data, parsed.sig);
	}

	static ParsedQr parse(String qrData) {
		if (qrData != null && qrData.startsWith(QrKeys.ROTATING_PREFIX)) {
			int dot = qrData.lastIndexOf('.');
			if (dot < 7) throw ApiException.bad("Malformed QR");
			String[] p = qrData.substring(6, dot).split("\\|");
			if (p.length != 3) throw ApiException.bad("Malformed QR");
			try {
				return new ParsedQr(UUID.fromString(p[0]), UUID.fromString(p[1]), null, -1, qrData.substring(dot + 1), false, true,
						Long.parseLong(p[2]));
			} catch (IllegalArgumentException e) {
				throw ApiException.bad("Malformed QR");
			}
		}
		boolean legacy;
		if (qrData != null && qrData.startsWith(QrKeys.PREFIX)) {
			legacy = false;
		} else if (qrData != null && qrData.startsWith(QrKeys.LEGACY_PREFIX)) {
			legacy = true;
		} else {
			throw ApiException.bad("Not an Azantix ticket");
		}
		int last = qrData.lastIndexOf('.');
		if (last < 7) throw ApiException.bad("Malformed QR");
		String sig = qrData.substring(last + 1);
		String data = qrData.substring(6, last);
		String[] parts = data.split("\\|");
		if (parts.length != 4) throw ApiException.bad("Malformed QR");
		try {
			return new ParsedQr(UUID.fromString(parts[0]), UUID.fromString(parts[1]), parts[2], Integer.parseInt(parts[3]), sig, legacy, false, -1);
		} catch (IllegalArgumentException e) {
			throw ApiException.bad("Malformed QR");
		}
	}

	record ParsedQr(UUID ticketId, UUID eventId, String seed, int window, String sig, boolean legacy, boolean rotating, long step) {}
}
