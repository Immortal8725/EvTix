package za.vula.api.whatsapp;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * The WhatsApp bot's conversation, as a pure function: (what they typed, what we showed last) -> reply. No database or
 * network here, so every path is unit-tested. Buying always happens on the web through a payment link, so the bot never
 * takes card details or creates orders on its own.
 */
public final class WhatsAppBot {
	private WhatsAppBot() {
	}

	public static final int PAGE = 5;
	private static final ZoneId SA = ZoneId.of("Africa/Johannesburg");
	private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("EEE d MMM, HH:mm", Locale.forLanguageTag("en-ZA"));

	public record EventCard(UUID id, String title, String slug, String city, OffsetDateTime starts, BigDecimal fromPrice) {
	}

	public record TicketCard(UUID id, String eventTitle, OffsetDateTime starts) {
	}

	/** What the bot can look up. The service backs this with SQL; tests use a fake. */
	public interface Lookup {
		List<EventCard> search(String query, int limit);

		EventCard event(UUID id);

		List<TicketCard> ticketsForPhone(String phone);

		/** Ticket types on sale for an event, cheapest first. */
		default List<TypeCard> types(UUID eventId) {
			return List.of();
		}

		/** Holds tickets for the WhatsApp sender's account; returns the order ID, or null when they have no account yet. */
		default UUID hold(String phone, UUID eventId, UUID typeId, int qty) {
			return null;
		}
	}

	public record TypeCard(UUID id, String name, BigDecimal price, int available) {
	}

	public enum Intent { MENU, FIND, PICK, BUY, TICKETS, STOP, UNKNOWN }

	public record Parsed(Intent intent, String query, int number) {
	}

	public record Reply(String text, List<UUID> shownEventIds, UUID pickedEventId) {
	}

	public static Parsed parse(String raw) {
		String t = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
		if (t.isEmpty() || t.matches("(hi|hello|hey|howzit|sawubona|molo|dumela|menu|help|start)[!. ]*")) {
			return new Parsed(Intent.MENU, "", 0);
		}
		if (t.matches("(stop|unsubscribe|opt out)[!. ]*")) {
			return new Parsed(Intent.STOP, "", 0);
		}
		if (t.matches("(my )?tickets?[!. ]*|qr|my qr")) {
			return new Parsed(Intent.TICKETS, "", 0);
		}
		if (t.matches("\\d{1,2}")) {
			return new Parsed(Intent.PICK, "", Integer.parseInt(t));
		}
		var buy = java.util.regex.Pattern.compile("^(?:buy|book)(?: (\\d{1,2}))?(?: (?:of|x|×) ?(\\d{1,2}))?$").matcher(t);
		if (buy.matches()) {
			return new Parsed(Intent.BUY, buy.group(2) == null ? "" : buy.group(2), buy.group(1) == null ? 1 : Integer.parseInt(buy.group(1)));
		}
		var find = java.util.regex.Pattern.compile("^(?:find|search|events?|what'?s on|whats on)(?: (?:in |near )?(.*))?$").matcher(t);
		if (find.matches()) {
			return new Parsed(Intent.FIND, find.group(1) == null ? "" : find.group(1).trim(), 0);
		}
		return new Parsed(Intent.UNKNOWN, t, 0);
	}

	public static Reply reply(String phone, String text, List<UUID> lastShown, UUID picked, Lookup lookup, String webOrigin) {
		Parsed p = parse(text);
		String web = webOrigin == null ? "" : webOrigin.replaceAll("/+$", "");
		switch (p.intent()) {
			case MENU:
				return new Reply("""
						Hi from Azantix 🎟️
						• *find* to see what's on (or *find jazz*, *find Durban*)
						• a number to pick an event from the list
						• *buy 2* to get a payment link for 2 tickets
						• *tickets* for your ticket QR links
						• *stop* to stop messages""", lastShown, picked);
			case STOP:
				return new Reply("Done, we won't message you again. Send *hi* any time to start again.", List.of(), null);
			case FIND: {
				List<EventCard> found = lookup.search(p.query(), PAGE);
				if (found.isEmpty()) {
					return new Reply("Nothing coming up for \"" + p.query() + "\". Try *find* on its own, or another city or genre.", List.of(), null);
				}
				StringBuilder b = new StringBuilder("Here's what's on").append(p.query().isEmpty() ? "" : " for \"" + p.query() + "\"").append(":\n");
				List<UUID> ids = new ArrayList<>();
				for (int i = 0; i < found.size(); i++) {
					EventCard e = found.get(i);
					ids.add(e.id());
					b.append('\n').append(i + 1).append(". *").append(e.title()).append("*\n   ").append(when(e.starts())).append(" · ").append(e.city())
							.append(" · ").append(price(e.fromPrice()));
				}
				b.append("\n\nReply with a number to pick one.");
				return new Reply(b.toString(), ids, null);
			}
			case PICK: {
				if (lastShown == null || p.number() < 1 || p.number() > lastShown.size()) {
					return new Reply("Send *find* first, then the number of the event you want.", lastShown, picked);
				}
				EventCard e = lookup.event(lastShown.get(p.number() - 1));
				if (e == null) {
					return new Reply("That event isn't on sale any more. Send *find* for the latest list.", lastShown, null);
				}
				List<TypeCard> types = lookup.types(e.id());
				StringBuilder b = new StringBuilder("*" + e.title() + "*\n" + when(e.starts()) + " · " + e.city() + " · " + price(e.fromPrice()) + "\n" + web
						+ "/events/" + e.slug() + "?src=whatsapp");
				if (types.size() > 1) {
					b.append("\n\nTickets:");
					for (int i = 0; i < types.size(); i++) {
						TypeCard tc = types.get(i);
						b.append("\n").append(i + 1).append(". ").append(tc.name()).append(" · ").append(tc.price().signum() == 0 ? "Free" : "R" + tc.price().setScale(0, java.math.RoundingMode.HALF_UP).toPlainString())
								.append(tc.available() <= 0 ? " · sold out" : "");
					}
					b.append("\n\nReply *buy 2 of 1* (2 tickets of type 1) for a payment link.");
				} else {
					b.append("\n\nReply *buy* (or *buy 3*) for a payment link.");
				}
				return new Reply(b.toString(), lastShown, e.id());
			}
			case BUY: {
				if (picked == null) {
					return new Reply("Pick an event first: send *find*, then its number.", lastShown, null);
				}
				int qty = Math.max(1, Math.min(10, p.number()));
				EventCard e = lookup.event(picked);
				if (e == null) {
					return new Reply("That event isn't on sale any more. Send *find* for the latest list.", lastShown, null);
				}
				List<TypeCard> types = lookup.types(e.id());
				TypeCard type = null;
				if (!types.isEmpty()) {
					int n = p.query().isEmpty() ? 1 : Integer.parseInt(p.query());
					if (n < 1 || n > types.size()) {
						return new Reply("There are " + types.size() + " ticket types. Reply *buy 2 of 1* to pick type 1.", lastShown, picked);
					}
					type = types.get(n - 1);
					if (type.available() < qty) {
						return new Reply(type.available() <= 0 ? type.name() + " is sold out." : "Only " + type.available() + " " + type.name() + " left.", lastShown, picked);
					}
					UUID order = lookup.hold(phone, e.id(), type.id(), qty);
					if (order != null) {
						return new Reply("Held " + qty + " × " + type.name() + " for *" + e.title() + "* for 10 minutes. Pay here:\n" + web + "/checkout/" + order
								+ "?src=whatsapp\n\nThe price is locked while the hold lasts. Your ticket QR comes back to this chat.", lastShown, picked);
					}
				}
				return new Reply("Pay here for " + qty + " × *" + e.title() + "*" + (type == null ? "" : " (" + type.name() + ")") + ":\n" + web + "/events/" + e.slug()
						+ "?src=whatsapp&qty=" + qty + (type == null ? "" : "&type=" + type.id())
						+ "\n\nSign in with this number and your ticket QR comes straight back to this chat.", lastShown, picked);
			}
			case TICKETS: {
				List<TicketCard> mine = lookup.ticketsForPhone(phone);
				if (mine.isEmpty()) {
					return new Reply("No upcoming tickets on this number yet. Send *find* to see what's on.", lastShown, picked);
				}
				StringBuilder b = new StringBuilder("Your tickets (the QR changes every few seconds, so open the link at the gate):\n");
				for (TicketCard t : mine) {
					b.append("\n• *").append(t.eventTitle()).append("*, ").append(when(t.starts())).append("\n  ").append(web).append("/tickets/").append(t.id());
				}
				return new Reply(b.toString(), lastShown, picked);
			}
			default:
				return new Reply("Sorry, I didn't get that. Send *find* to see events or *hi* for the menu.", lastShown, picked);
		}
	}

	static String when(OffsetDateTime t) {
		return t == null ? "" : WHEN.format(t.atZoneSameInstant(SA));
	}

	static String price(BigDecimal p) {
		return p == null || p.signum() == 0 ? "Free" : "from R" + p.setScale(0, java.math.RoundingMode.HALF_UP).toPlainString();
	}

	/** Meta signs the raw body: X-Hub-Signature-256: sha256=<hex HMAC-SHA256 with the app secret>. */
	public static boolean signatureOk(String appSecret, String raw, String header) {
		if (appSecret == null || appSecret.isBlank() || header == null || !header.startsWith("sha256=")) {
			return false;
		}
		return za.vula.api.common.Util.timingSafeEq(za.vula.api.common.Util.hmacSha256(appSecret, raw == null ? "" : raw), header.substring(7));
	}

	/** SA numbers come in as 27XXXXXXXXX; the users table keeps +27XXXXXXXXX. */
	public static String toE164(String waId) {
		String d = waId == null ? "" : waId.replaceAll("\\D", "");
		if (d.startsWith("0") && d.length() == 10) {
			d = "27" + d.substring(1);
		}
		return d.isEmpty() ? "" : "+" + d;
	}
}
