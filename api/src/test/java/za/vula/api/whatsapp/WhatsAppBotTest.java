package za.vula.api.whatsapp;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.common.Util;
import za.vula.api.whatsapp.WhatsAppBot.EventCard;
import za.vula.api.whatsapp.WhatsAppBot.Intent;

class WhatsAppBotTest {
	static final OffsetDateTime FRI = OffsetDateTime.of(2026, 11, 6, 18, 0, 0, 0, ZoneOffset.UTC);
	static final EventCard JAZZ = new EventCard(UUID.randomUUID(), "Jazz on the Lawn", "jazz-lawn", "Durban", FRI, new BigDecimal("150"));
	static final EventCard FREE = new EventCard(UUID.randomUUID(), "Campus Praise Night", "praise", "Pretoria", FRI, BigDecimal.ZERO);

	static final WhatsAppBot.Lookup FAKE = new WhatsAppBot.Lookup() {
		public List<EventCard> search(String q, int n) {
			return q.contains("nothing") ? List.of() : List.of(JAZZ, FREE);
		}

		public EventCard event(UUID id) {
			return id.equals(JAZZ.id()) ? JAZZ : id.equals(FREE.id()) ? FREE : null;
		}

		public List<WhatsAppBot.TicketCard> ticketsForPhone(String p) {
			return p.equals("+27820000001") ? List.of(new WhatsAppBot.TicketCard(UUID.fromString("00000000-0000-0000-0000-000000000001"), "Jazz on the Lawn", FRI)) : List.of();
		}
	};

	@Test
	void understandsSaGreetingsAndCommands() {
		assertEquals(Intent.MENU, WhatsAppBot.parse("Howzit!").intent());
		assertEquals(Intent.MENU, WhatsAppBot.parse("sawubona").intent());
		assertEquals(Intent.FIND, WhatsAppBot.parse("find jazz").intent());
		assertEquals("durban", WhatsAppBot.parse("events in Durban").query());
		assertEquals("", WhatsAppBot.parse("what's on").query());
		assertEquals(3, WhatsAppBot.parse("buy 3").number());
		assertEquals(1, WhatsAppBot.parse("book").number());
		assertEquals(Intent.PICK, WhatsAppBot.parse(" 2 ").intent());
		assertEquals(Intent.TICKETS, WhatsAppBot.parse("my tickets").intent());
		assertEquals(Intent.STOP, WhatsAppBot.parse("STOP").intent());
		assertEquals(Intent.UNKNOWN, WhatsAppBot.parse("blah").intent());
	}

	@Test
	void findPickBuyFlow() {
		var list = WhatsAppBot.reply("+27820000001", "find", List.of(), null, FAKE, "https://azantix.co.za/");
		assertTrue(list.text().contains("1. *Jazz on the Lawn*"));
		assertTrue(list.text().contains("Fri 6 Nov, 20:00"), "shown in SA time: " + list.text());
		assertTrue(list.text().contains("Free"));
		assertEquals(2, list.shownEventIds().size());

		var pick = WhatsAppBot.reply("+27820000001", "1", list.shownEventIds(), null, FAKE, "https://azantix.co.za");
		assertEquals(JAZZ.id(), pick.pickedEventId());
		assertTrue(pick.text().contains("https://azantix.co.za/events/jazz-lawn?src=whatsapp"));

		var buy = WhatsAppBot.reply("+27820000001", "buy 30", pick.shownEventIds(), pick.pickedEventId(), FAKE, "https://azantix.co.za");
		assertTrue(buy.text().contains("qty=10"), "capped at 10");
	}

	@Test
	void guardsAgainstOutOfOrderMessages() {
		assertTrue(WhatsAppBot.reply("x", "4", List.of(JAZZ.id()), null, FAKE, "").text().startsWith("Send *find* first"));
		assertTrue(WhatsAppBot.reply("x", "buy", List.of(), null, FAKE, "").text().startsWith("Pick an event first"));
		assertTrue(WhatsAppBot.reply("x", "find nothing", List.of(), null, FAKE, "").text().startsWith("Nothing coming up"));
		assertNull(WhatsAppBot.reply("x", "stop", List.of(JAZZ.id()), JAZZ.id(), FAKE, "").pickedEventId());
	}

	@Test
	void sendsTicketLinksOnlyForThatNumber() {
		assertTrue(WhatsAppBot.reply("+27820000001", "tickets", List.of(), null, FAKE, "https://a.co").text().contains("https://a.co/tickets/00000000-0000-0000-0000-000000000001"));
		assertTrue(WhatsAppBot.reply("+27820000002", "tickets", List.of(), null, FAKE, "https://a.co").text().startsWith("No upcoming tickets"));
	}

	@Test
	void signatureAndPhones() {
		String body = "{\"entry\":[]}";
		assertTrue(WhatsAppBot.signatureOk("s", body, "sha256=" + Util.hmacSha256("s", body)));
		assertFalse(WhatsAppBot.signatureOk("s", body, "sha256=00"));
		assertFalse(WhatsAppBot.signatureOk(null, body, "sha256=" + Util.hmacSha256("s", body)));
		assertEquals("+27821234567", WhatsAppBot.toE164("27821234567"));
		assertEquals("+27821234567", WhatsAppBot.toE164("0821234567"));
	}

	@Test
	void mockRecordsAndNoKeysMeansMock() {
		var m = new WhatsAppCloud.Mock();
		m.send("27820000001", "hi");
		assertEquals(1, m.sent().size());
		assertFalse(WhatsAppCloud.fromEnv().live());
		assertEquals("\"a\\\"b\\nc\"", WhatsAppCloud.Graph.json("a\"b\nc"));
	}
}
