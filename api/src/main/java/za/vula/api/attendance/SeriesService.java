package za.vula.api.attendance;

import java.time.LocalDate;
import java.time.OffsetDateTime;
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
		String rule = body.get("repeatRule") == null ? "none" : body.get("repeatRule").toString();
		if (!SeriesRules.RULES.contains(rule)) throw ApiException.bad("Repeat must be none, daily, weekly or custom dates");
		e.setRepeatRule(rule);
		Object until = body.get("repeatUntil");
		e.setRepeatUntil(until == null || until.toString().isBlank() ? null : LocalDate.parse(until.toString()));
		Object dates = body.get("repeatDates");
		if (dates instanceof Collection<?> c) {
			List<String> clean = new ArrayList<>();
			for (Object d : c) clean.add(LocalDate.parse(d.toString()).toString());
			e.setRepeatDates(String.join(",", clean));
		} else {
			e.setRepeatDates(dates == null ? null : dates.toString());
		}
		events.save(e);
		ensure(e);
		return view(e);
	}

	/** Idempotent: inserts any missing start in the window. Cancelled or moved slots stay put, so they never come back. */
	@Transactional
	public int ensure(Event e) {
		if (!isSeries(e)) return 0;
		OffsetDateTime now = OffsetDateTime.now();
		List<OffsetDateTime> starts = SeriesRules.occurrences(e.getRepeatRule(), e.getStartDateTime(), e.getRepeatUntil(),
				e.getRepeatDates(), now);
		Set<java.time.Instant> have = new HashSet<>();
		for (EventSession s : sessions.findByEventIdOrderByStartsAtAsc(e.getId())) have.add(s.getStartsAt().toInstant());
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
		for (Event e : events.findAllById(sessions.seriesEventIds())) n += ensure(e);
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
