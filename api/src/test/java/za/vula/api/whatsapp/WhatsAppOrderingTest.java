package za.vula.api.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import za.vula.api.whatsapp.WhatsAppBot.TypeCard;

class WhatsAppOrderingTest {
	static final UUID ORDER = UUID.fromString("00000000-0000-0000-0000-0000000000aa");
	static final TypeCard GA = new TypeCard(UUID.randomUUID(), "General", new BigDecimal("150"), 50);
	static final TypeCard VIP = new TypeCard(UUID.randomUUID(), "VIP", new BigDecimal("400"), 1);

	static WhatsAppBot.Lookup lookup(boolean hasAccount) {
		return new WhatsAppBot.Lookup() {
			public List<WhatsAppBot.EventCard> search(String q, int n) {
				return List.of(WhatsAppBotTest.JAZZ);
			}

			public WhatsAppBot.EventCard event(UUID id) {
				return WhatsAppBotTest.JAZZ;
			}

			public List<WhatsAppBot.TicketCard> ticketsForPhone(String p) {
				return List.of();
			}

			public List<TypeCard> types(UUID e) {
				return List.of(GA, VIP);
			}

			public UUID hold(String phone, UUID e, UUID t, int q) {
				return hasAccount ? ORDER : null;
			}
		};
	}

	@Test
	void pickShowsTicketTypes() {
		var r = WhatsAppBot.reply("+27820000001", "1", List.of(WhatsAppBotTest.JAZZ.id()), null, lookup(true), "https://azantix.co.za");
		assertThat(r.text()).contains("1. General · R150").contains("2. VIP · R400").contains("buy 2 of 1");
	}

	@Test
	void buyHoldsAndSendsCheckoutLink() {
		var r = WhatsAppBot.reply("+27820000001", "buy 2 of 1", List.of(), WhatsAppBotTest.JAZZ.id(), lookup(true), "https://azantix.co.za");
		assertThat(r.text()).contains("Held 2 × General").contains("https://azantix.co.za/checkout/" + ORDER);
	}

	@Test
	void noAccountFallsBackToEventLink() {
		var r = WhatsAppBot.reply("+27820000009", "buy 1 of 2", List.of(), WhatsAppBotTest.JAZZ.id(), lookup(false), "https://azantix.co.za");
		assertThat(r.text()).contains("/events/jazz-lawn?src=whatsapp&qty=1&type=" + VIP.id());
	}

	@Test
	void stockAndTypeChecks() {
		assertThat(WhatsAppBot.reply("+2782", "buy 3 of 2", List.of(), WhatsAppBotTest.JAZZ.id(), lookup(true), "").text()).contains("Only 1 VIP left");
		assertThat(WhatsAppBot.reply("+2782", "buy 1 of 7", List.of(), WhatsAppBotTest.JAZZ.id(), lookup(true), "").text()).contains("2 ticket types");
	}
}
