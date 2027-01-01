package za.vula.api.organiser;

import java.time.OffsetDateTime;
import java.util.*;

/**
 * Ready-made event setups for the two launch beachheads: campus (TUT, UP) and church / gospel. A kit turns a few
 * answers into a normal draft event with sensible ticket types, which the organiser reviews before publishing.
 */
public final class LaunchKit {
	public record Kit(String id, String name, String category, String community, boolean studentGated, List<String> checklist) {}

	public static final List<Kit> KITS = List.of(
			new Kit("campus-party", "Campus party or res bash", "music", "campus", true, List.of(
					"Get the SRC or residence committee on board and put their name on the poster",
					"Make student reps affiliates so each one earns from their own link",
					"Keep Early Bird low; students pay with Capitec Pay or at the door",
					"Print the Verified on Azantix poster with the event QR",
					"Download the guest list on the Gate app before the doors open")),
			new Kit("campus-free", "Free campus event (talk, careers day, sports)", "community", "campus", true, List.of(
					"Free registration with a hard cap at the hall's capacity",
					"Ask people to bring their student card; the Gate app checks campus tickets",
					"Share the link in residence WhatsApp groups")),
			new Kit("church-conference", "Church conference or youth camp", "religious", "gospel", false, List.of(
					"Use the Verified on Azantix badge so members know the link is real, not a scam",
					"Group tickets let one person pay for the whole cell group or family",
					"Keep the door till ready for people who pay cash",
					"Announce from the pulpit with the event QR on screen")),
			new Kit("gospel-concert", "Gospel concert", "music", "gospel", false, List.of(
					"Warn members: only buy from the Azantix link or the church office",
					"Turn on the waiting list in case it sells out",
					"Resale stays at face value, so no one profits from the congregation")));

	private LaunchKit() {}

	public static Optional<Kit> find(String id) {
		return KITS.stream().filter(k -> k.id().equals(id)).findFirst();
	}

	/** Builds the createEvent body for a kit. Required answers: title, startDateTime, venueName, venueAddress, city, capacity. */
	public static Map<String, Object> eventBody(Kit kit, Map<String, Object> a) {
		int capacity = Integer.parseInt(String.valueOf(a.getOrDefault("capacity", "200")));
		if (capacity < 10 || capacity > 100_000) throw za.vula.api.common.ApiException.bad("Capacity must be between 10 and 100 000");
		OffsetDateTime start = OffsetDateTime.parse(String.valueOf(a.get("startDateTime")));
		Map<String, Object> b = new HashMap<>();
		for (String k : List.of("title", "venueName", "venueAddress", "city")) if (a.get(k) != null) b.put(k, a.get(k));
		if (a.get("campus") != null && !a.get("campus").toString().isBlank()) b.put("campus", a.get("campus").toString().trim());
		b.put("startDateTime", start.toString());
		b.put("endDateTime", (a.get("endDateTime") != null ? OffsetDateTime.parse(a.get("endDateTime").toString()) : start.plusHours(5)).toString());
		b.put("category", kit.category());
		b.put("community", kit.community());
		b.put("studentGated", kit.studentGated());
		b.put("description", String.valueOf(a.getOrDefault("description", kit.name() + ". Tickets only on Azantix.")));
		b.put("refundPolicy", "Full refund if the event is cancelled. If it moves, a full refund within 14 days.");
		b.put("ticketTypes", types(kit.id(), capacity));
		return b;
	}

	static List<Map<String, Object>> types(String kit, int cap) {
		List<Map<String, Object>> t = new ArrayList<>();
		switch (kit) {
			case "campus-party" -> {
				t.add(type("Early Bird (students)", "50", cap * 30 / 100, 4, true));
				t.add(type("General (students)", "80", cap - cap * 30 / 100, 4, true));
			}
			case "campus-free", "church-conference-free" -> t.add(type("Free registration", "0", cap, 2, false));
			case "church-conference" -> {
				t.add(type("Individual", "150", cap * 60 / 100, 4, false));
				t.add(type("Group of 5", "650", Math.max(1, cap * 40 / 100 / 5), 4, false));
			}
			case "gospel-concert" -> {
				t.add(type("General", "200", cap * 85 / 100, 6, false));
				t.add(type("VIP", "450", cap - cap * 85 / 100, 4, false));
			}
			default -> t.add(type("General", "100", cap, 6, false));
		}
		return t;
	}

	private static Map<String, Object> type(String name, String price, int qty, int max, boolean student) {
		Map<String, Object> m = new HashMap<>();
		m.put("name", name);
		m.put("price", price);
		m.put("quantity", Math.max(1, qty));
		m.put("maxPerOrder", max);
		m.put("studentOnly", student);
		return m;
	}
}
