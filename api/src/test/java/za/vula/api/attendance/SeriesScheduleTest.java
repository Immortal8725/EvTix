package za.vula.api.attendance;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.domain.Event;
import za.vula.api.domain.EventSession;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.EventSessionRepo;

class SeriesScheduleTest {
	@Test
	void regeneratingAfterOneCancellationDoesNotDuplicateOrRemoveOtherDates() {
		Event event = new Event();
		event.setId(UUID.randomUUID());
		event.setListingType("drop_in");
		event.setStatus("published");
		event.setRepeatRule("weekly");
		var first = OffsetDateTime.now(SeriesRules.SAST).plusDays(1).withHour(9).withMinute(0).withSecond(0).withNano(0);
		event.setStartDateTime(first.minusYears(5));
		event.setEndDateTime(event.getStartDateTime().plusHours(1));
		EventRepo events = mock(EventRepo.class);
		EventSessionRepo sessions = mock(EventSessionRepo.class);
		when(events.lockForSeries(event.getId())).thenReturn(Optional.of(event));
		List<EventSession> stored = new ArrayList<>();
		when(sessions.findByEventIdAndStartsAtAfterOrderByStartsAtAsc(eq(event.getId()), any()))
				.thenAnswer(i -> List.copyOf(stored));
		when(sessions.saveAll(anyList())).thenAnswer(i -> {
			List<EventSession> added = i.getArgument(0);
			for (var s : added) {
				s.setId(UUID.randomUUID());
				stored.add(s);
			}
			return added;
		});
		SeriesService logic = new SeriesService(sessions, events);
		assertTrue(logic.ensure(event) >= 7);
		int total = stored.size();
		EventSession cancelled = stored.get(0);
		when(sessions.findById(cancelled.getId())).thenReturn(Optional.of(cancelled));
		when(sessions.save(any(EventSession.class))).thenAnswer(i -> i.getArgument(0));
		logic.editSession(event, cancelled.getId(), Map.of("status", "cancelled"));
		assertEquals(0, logic.ensure(event));
		assertEquals(total, stored.size());
		assertEquals("cancelled", stored.get(0).getStatus());
		assertTrue(stored.subList(1, total).stream().allMatch(s -> "scheduled".equals(s.getStatus())));
	}
}
