package za.vula.api.attendance;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.Arrays;
import java.util.TreeSet;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.EventSession;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.EventSessionRepo;

/** Event series: a repeat rule plus a rolling 8-week window of generated sessions. */
@Service
public class SeriesService {
	private final EventSessionRepo sessions;
	private final EventRepo events;

	public SeriesService(EventSessionRepo sessions, EventRepo events) {
		this.sessions = sessions;
		this.events = events;
	}

	public static boolean isSeries(Event e) {
		return e != null && e.getRepeatRule() != null && !"none".equals(e.getRepeatRule());
	}

	@Transactional
	public Map<String, Object> setRule(Event e, Map<String, Object> body) {
		e = lock(e);
		if (za.vula.api.listing.ExternalListing.isDropIn(e) && "published".equals(e.getStatus())) {
			throw ApiException.conflict("Edit individual dates, or cancel this series and make a new one to change the repeat pattern");
		}
		configure(e, body);
		if (za.vula.api.listing.ExternalListing.isDropIn(e) && "draft".equals(e.getStatus())) {
			// A draft is not public and has no registrations. Regenerate its preview without stale old dates.
			sessions.deleteByEventId(e.getId());
			sessions.flush();
		}
		events.save(e);
		ensureLocked(e);
		return view(e);
	}

	/** Shared by the create wizard and the series editor. Dates are parsed before they reach storage. */
	public static void configure(Event e, Map<String, Object> body) {
		String rule = body.get("repeatRule") == null ? "none" : body.get("repeatRule").toString();
		if (!SeriesRules.RULES.contains(rule)) throw ApiException.bad("Repeat must be none, daily, weekly or custom dates");
		if (e.getStartDateTime() == null) throw ApiException.bad("Add a first start date to set repeats");
		LocalDate first = e.getStartDateTime().atZoneSameInstant(SeriesRules.SAST).toLocalDate();
		Object rawDates = body.get("repeatDates");
		Collection<?> dates = rawDates instanceof Collection<?> c ? c : rawDates == null || rawDates.toString().isBlank()
				? List.of() : Arrays.asList(rawDates.toString().split(","));
		if (dates.size() > SeriesRules.MAX_SESSIONS) throw ApiException.bad("Choose no more than 120 custom dates");
		TreeSet<String> clean = new TreeSet<>();
		LocalDate until;
		try {
			Object rawUntil = body.get("repeatUntil");
			until = rawUntil == null || rawUntil.toString().isBlank() ? null : LocalDate.parse(rawUntil.toString().trim());
			if (!"none".equals(rule) && until != null && until.isBefore(first)) throw ApiException.bad("Repeat end cannot be before the first date");
			if ("dates".equals(rule)) for (Object raw : dates) {
				LocalDate date = LocalDate.parse(String.valueOf(raw).trim());
				if (date.isBefore(first) || (until != null && date.isAfter(until))) {
					throw ApiException.bad("Custom dates must be between the first date and the repeat end");
				}
				clean.add(date.toString());
			}
		} catch (DateTimeParseException ex) {
			throw ApiException.bad("Use valid dates for the series");
		}
		e.setRepeatRule(rule);
		e.setRepeatUntil("none".equals(rule) ? null : until);
		e.setRepeatDates(clean.isEmpty() ? null : String.join(",", clean));
	}

	/** Idempotent: inserts any missing start in the window. Cancelled or moved slots stay put, so they never come back. */
	@Transactional
	public int ensure(Event e) {
		if (!isSeries(e)) return 0;
		return ensureLocked(lock(e));
	}

	private Event lock(Event e) {
		return events.lockForSeries(e.getId()).orElseThrow(() -> ApiException.notFound("Event not found"));
	}

	private int ensureLocked(Event e) {
		if (!isSeries(e) || "cancelled".equals(e.getStatus()) || "taken_down".equals(e.getStatus())) return 0;
		OffsetDateTime now = OffsetDateTime.now();
		List<OffsetDateTime> starts = SeriesRules.occurrences(e.getRepeatRule(), e.getStartDateTime(), e.getRepeatUntil(),
				e.getRepeatDates(), now);
		Set<java.time.Instant> have = new HashSet<>();
		for (EventSession s : sessions.findByEventIdAndStartsAtAfterOrderByStartsAtAsc(e.getId(), now.minusDays(2))) have.add(s.getStartsAt().toInstant());
		var len = SeriesRules.length(e.getStartDateTime(), e.getEndDateTime());
		List<EventSession> add = new ArrayList<>();
		for (OffsetDateTime t : starts) {
			if (have.contains(t.toInstant())) continue;
			if (t.isBefore(now.minusDays(1))) continue; // never back-fill the past
			EventSession s = new EventSession();
			s.setEventId(e.getId());
			s.setStartsAt(t);
			s.setEndsAt(t.plus(len));
			add.add(s);
		}
		sessions.saveAll(add);
		return add.size();
	}

	/** Nightly: roll every series' window forward. */
	@Scheduled(cron = "${VULA_SERIES_ROLL_CRON:0 5 2 * * *}", zone = "Africa/Johannesburg")
	@Transactional
	public int rollAll() {
		int n = 0;
		for (UUID id : sessions.seriesEventIds().stream().sorted().toList()) {
			var current = events.lockForSeries(id);
			if (current.isPresent()) n += ensureLocked(current.get());
		}
		return n;
	}

	/** The session check-in should tie to at time {@code at}, or null when none is open. */
	public EventSession current(Event e, OffsetDateTime at) {
		if (!isSeries(e)) return null;
		OffsetDateTime t = at == null ? OffsetDateTime.now() : at;
		List<EventSession> open = sessions.running(e.getId(), t.plus(SeriesRules.OPENS_BEFORE), t.minus(SeriesRules.CLOSES_AFTER));
		return open.isEmpty() ? null : open.get(0);
	}

	public EventSession owned(Event e, UUID sessionId) {
		EventSession s = sessions.findById(sessionId).orElseThrow(() -> ApiException.notFound("Session not found"));
		if (!s.getEventId().equals(e.getId())) throw ApiException.notFound("Session not found");
		return s;
	}

	/** Cancel, restore, move or re-time one session. Moving cancels the old slot and adds an edited one. */
	@Transactional
	public Map<String, Object> editSession(Event e, UUID sessionId, Map<String, Object> body) {
		e = lock(e);
		EventSession s = owned(e, sessionId);
		if (body.containsKey("status")) {
			String st = body.get("status").toString();
			if (!st.equals("cancelled") && !st.equals("scheduled")) throw ApiException.bad("Status must be scheduled or cancelled");
			s.setStatus(st);
		}
		if (body.containsKey("note")) s.setNote(body.get("note") == null ? null : body.get("note").toString());
		if (body.get("startsAt") != null) {
			OffsetDateTime ns = OffsetDateTime.parse(body.get("startsAt").toString());
			OffsetDateTime ne = body.get("endsAt") == null ? ns.plus(java.time.Duration.between(s.getStartsAt(), s.getEndsAt()))
					: OffsetDateTime.parse(body.get("endsAt").toString());
			if (!ne.isAfter(ns)) throw ApiException.bad("A session must end after it starts");
			if (!ns.toInstant().equals(s.getStartsAt().toInstant())) {
				if (sessions.existsByEventIdAndStartsAt(e.getId(), ns)) {
					throw ApiException.conflict("Another session already uses this start time");
				}
				s.setStatus("cancelled");
				s.setNote("Moved");
				sessions.save(s);
				EventSession moved = new EventSession();
				moved.setEventId(e.getId());
				moved.setStartsAt(ns);
				moved.setEndsAt(ne);
				moved.setEdited(true);
				moved.setNote(body.get("note") == null ? null : body.get("note").toString());
				return sessionView(sessions.save(moved));
			}
			s.setEndsAt(ne);
			s.setEdited(true);
		}
		return sessionView(sessions.save(s));
	}

	/** Cancel the whole series from now on: future sessions cancelled, rule ends today. Past registers stay. */
	@Transactional
	public Map<String, Object> cancelSeries(Event e) {
		e = lock(e);
		ensureLocked(e);
		OffsetDateTime now = OffsetDateTime.now();
		List<EventSession> future = sessions.findByEventIdAndStartsAtAfterOrderByStartsAtAsc(e.getId(), now);
		future.forEach(s -> s.setStatus("cancelled"));
		sessions.saveAll(future);
		e.setRepeatUntil(now.atZoneSameInstant(SeriesRules.SAST).toLocalDate());
		events.save(e);
		return view(e);
	}

	public Map<String, Object> view(Event e) {
		Map<String, Object> out = new HashMap<>();
		out.put("repeatRule", e.getRepeatRule());
		out.put("repeatUntil", e.getRepeatUntil() == null ? null : e.getRepeatUntil().toString());
		out.put("repeatDates", e.getRepeatDates());
		out.put("windowWeeks", SeriesRules.WINDOW_WEEKS);
		out.put("sessions", sessions.findByEventIdOrderByStartsAtAsc(e.getId()).stream().map(SeriesService::sessionView).toList());
		return out;
	}

	/** Gate picker: today's (SAST) scheduled sessions for many events in one query. */
	public Map<UUID, EventSession> todayFor(Collection<UUID> eventIds) {
		Map<UUID, EventSession> out = new HashMap<>();
		if (eventIds.isEmpty()) return out;
		var day = OffsetDateTime.now().atZoneSameInstant(SeriesRules.SAST).toLocalDate();
		OffsetDateTime from = day.atStartOfDay(SeriesRules.SAST).toOffsetDateTime();
		for (EventSession s : sessions.between(eventIds, from, from.plusDays(1))) out.putIfAbsent(s.getEventId(), s);
		return out;
	}

	public Map<UUID, EventSession> nextFor(Collection<UUID> eventIds) {
		Map<UUID, EventSession> out = new HashMap<>();
		if (eventIds.isEmpty()) return out;
		OffsetDateTime now = OffsetDateTime.now();
		for (EventSession s : sessions.upcoming(eventIds, now, now.plusWeeks(SeriesRules.WINDOW_WEEKS).plusDays(1))) {
			out.putIfAbsent(s.getEventId(), s);
		}
		return out;
	}

	public static Map<String, Object> sessionView(EventSession s) {
		Map<String, Object> m = new HashMap<>();
		m.put("id", s.getId());
		m.put("startsAt", s.getStartsAt().toString());
		m.put("endsAt", s.getEndsAt().toString());
		m.put("status", s.getStatus());
		m.put("edited", s.isEdited());
		m.put("note", s.getNote());
		m.put("posterUrl", s.getPosterUrl());
		return m;
	}

	public EventSessionRepo repo() {
		return sessions;
	}
}
