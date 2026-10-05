package za.vula.api.organiser;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** Fair drop queue. People enter checkout in join order, one batch at a time. */
public final class DropQueue {
	private DropQueue() {}

	public record Person(String id, int position, String status) {}

	public static int batchesDue(OffsetDateTime start, OffsetDateTime now, int batchSeconds) {
		if (start == null || now == null || now.isBefore(start)) {
			return 0;
		}
		long elapsed = Math.max(0, Duration.between(start, now).getSeconds());
		int interval = Math.max(batchSeconds, 1);
		return (int) (elapsed / interval) + 1;
	}

	public static List<String> admit(List<Person> waitingInOrder, int batchSize, int batchesDue, int alreadyAdmitted) {
		int slots = Math.max(0, batchesDue) * Math.max(batchSize, 1);
		int room = Math.max(0, slots - Math.max(alreadyAdmitted, 0));
		List<Person> ordered = new ArrayList<>(waitingInOrder == null ? List.of() : waitingInOrder);
		ordered.sort(Comparator.comparingInt(Person::position));
		List<String> ids = new ArrayList<>();
		for (Person person : ordered) {
			if (ids.size() >= room) {
				break;
			}
			if (!"waiting".equals(person.status())) {
				continue;
			}
			ids.add(person.id());
		}
		return ids;
	}

	public static boolean canCheckout(boolean queueEnabled, String status) {
		if (!queueEnabled) {
			return true;
		}
		return "admitted".equals(status);
	}
}
