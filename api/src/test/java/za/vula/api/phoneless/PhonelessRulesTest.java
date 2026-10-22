package za.vula.api.phoneless;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import za.vula.api.organiser.DoorTill;
import za.vula.api.security.AccessPolicy;

class PhonelessRulesTest {
	static final String SECRET = "test-secret";

	@Test
	void doorCodesAreTypeableAndUnambiguous() {
		Set<String> seen = new HashSet<>();
		for (int i = 0; i < 2000; i++) {
			String c = PhonelessRules.newDoorCode();
			assertTrue(c.matches("[346789ABCDEFGHJKMNPQRTUVWXY]{4}-[346789ABCDEFGHJKMNPQRTUVWXY]{4}"), c);
			seen.add(c);
		}
		assertTrue(seen.size() > 1990, "codes should almost never repeat");
		for (char bad : "0O1IL5S2Z".toCharArray()) assertEquals(-1, PhonelessRules.ALPHABET.indexOf(bad));
	}

	@Test
	void typedCodeIsNormalisedAndChecked() {
		assertEquals("AB3CDE47", PhonelessRules.normaliseCode(" ab3c-de47 "));
		assertTrue(PhonelessRules.wellFormed("AB3CDE47"));
		assertFalse(PhonelessRules.wellFormed("AB3CDE4"));
		assertFalse(PhonelessRules.wellFormed("AB3CDE40"));
		assertEquals("", PhonelessRules.normaliseCode(null));
	}

	@Test
	void codeHashIsScopedToTheEventAndIgnoresFormatting() {
		String a = PhonelessRules.codeHash(SECRET, "e1", "AB3C-DE47");
		assertEquals(a, PhonelessRules.codeHash(SECRET, "e1", "ab3cde47"));
		assertNotEquals(a, PhonelessRules.codeHash(SECRET, "e2", "AB3C-DE47"));
		assertNotEquals(a, PhonelessRules.codeHash("other", "e1", "AB3C-DE47"));
	}

	@Test
	void smsCarriesTheCodeButTheLogNeverDoes() {
		String sms = PhonelessRules.smsBody("Amapiano Sundays", "Sat 1 Nov 18:00", "AB3C-DE47", "VLA123");
		assertTrue(sms.contains("AB3C-DE47"));
		assertTrue(sms.length() <= 160, "fits one SMS: " + sms.length());
		String log = PhonelessRules.smsLogNotice("AB3C-DE47");
		assertFalse(log.contains("AB3C"));
		assertTrue(log.endsWith("47."));
	}

	@Test
	void printTokenVerifiesAndRejectsTamperOrReprint() {
		String tok = PhonelessRules.printToken(SECRET, "t1", "e1", "n1");
		assertTrue(PhonelessRules.isPrintToken(tok));
		PhonelessRules.PrintToken p = PhonelessRules.parsePrint(tok);
		assertTrue(PhonelessRules.printValid(SECRET, p, "e1", "n1"));
		assertFalse(PhonelessRules.printValid(SECRET, p, "e1", "n2"), "reprint replaces the nonce");
		assertFalse(PhonelessRules.printValid(SECRET, p, "e2", "n1"), "wrong event");
		assertFalse(PhonelessRules.printValid(SECRET, PhonelessRules.parsePrint(tok.replace(".t1.", ".t9.")), "e1", "n1"));
		assertNull(PhonelessRules.parsePrint("VLA|t1|x"));
		assertFalse(PhonelessRules.isPrintToken("{\"t\":\"rotating\"}"));
	}

	@Test
	void idNumberIsMinimisedToLastFour() {
		// 8001015009087 is a well-known valid-format SA ID used in examples.
		PhonelessRules.GuestId full = PhonelessRules.minimiseId(SECRET, "800101 5009 087");
		assertEquals("9087", full.last4());
		PhonelessRules.GuestId last = PhonelessRules.minimiseId(SECRET, "9087");
		assertEquals(full.hash(), last.hash(), "searching by the last 4 finds a full ID entry");
		assertFalse(full.hash().contains("800101"));
		assertThrows(IllegalArgumentException.class, () -> PhonelessRules.minimiseId(SECRET, "8001015009088"));
		assertThrows(IllegalArgumentException.class, () -> PhonelessRules.minimiseId(SECRET, "12"));
		assertNull(PhonelessRules.minimiseId(SECRET, "").last4());
	}

	@Test
	void idBarcodesYieldOnlyAValidIdNumber() {
		// Smart ID card PDF417: '|'-separated fields (layout simplified; real cards carry more fields).
		assertEquals("8001015009087", PhonelessRules.idFromBarcode("MOKOENA|THANDI|F|RSA|8001015009087|01 Jan 1980|RSA|Citizen"));
		// Green ID book Code 39/128: the number itself.
		assertEquals("8001015009087", PhonelessRules.idFromBarcode("8001015009087"));
		assertNull(PhonelessRules.idFromBarcode("8001015009088"), "bad check digit");
		assertNull(PhonelessRules.idFromBarcode("80010150090871"), "14 digits");
		assertNull(PhonelessRules.idFromBarcode("garbage"));
		assertNull(PhonelessRules.idFromBarcode(null));
	}

	@Test
	void scannedIdMatchesSaltedHashOnly() {
		PhonelessRules.GuestId g = PhonelessRules.minimiseId(SECRET, "8001015009087");
		assertNotNull(g.fullHash());
		assertFalse(g.fullHash().contains("8001015009087"));
		assertNotEquals(g.fullHash(), PhonelessRules.minimiseId(SECRET, "8001015009087").fullHash(), "salted per ticket");
		assertTrue(PhonelessRules.idMatches(SECRET, "8001015009087", g.hash(), g.fullHash(), g.salt()));
		// Same last 4, different person: rejected when we hold the full hash.
		String other = "9202204720083".substring(0, 9) + "9087";
		assertFalse(PhonelessRules.idMatches(SECRET, other, g.hash(), g.fullHash(), g.salt()));
		// Buyer gave only the last 4: falls back to last-4 match.
		PhonelessRules.GuestId l4 = PhonelessRules.minimiseId(SECRET, "9087");
		assertNull(l4.fullHash());
		assertTrue(PhonelessRules.idMatches(SECRET, "8001015009087", l4.hash(), null, null));
		assertFalse(PhonelessRules.idMatches(SECRET, "8001015001234", l4.hash(), null, null));
	}

	@Test
	void namesAreCleanedAndMaskedForStaff() {
		assertEquals("Thandi Mokoena", PhonelessRules.cleanName("  Thandi   Mokoena "));
		assertThrows(IllegalArgumentException.class, () -> PhonelessRules.cleanName("T"));
		assertEquals("Thandi M.", PhonelessRules.maskName("Thandi Nomsa Mokoena"));
		assertEquals("Guest", PhonelessRules.maskName(null));
		assertEquals("••• ••• 4567", PhonelessRules.maskPhone("0821234567"));
	}

	@Test
	void searchNeedsEnoughToStopFishing() {
		assertEquals("name", PhonelessRules.searchKind("Tha"));
		assertEquals("none", PhonelessRules.searchKind("Th"));
		assertEquals("id_last4", PhonelessRules.searchKind("9087"));
		assertEquals("phone", PhonelessRules.searchKind("082 123 4567"));
		assertEquals("none", PhonelessRules.searchKind("123"));
		assertEquals("none", PhonelessRules.searchKind(null));
	}

	@Test
	void limiterBlocksBruteForceThenRecovers() {
		PhonelessRules.Limiter l = new PhonelessRules.Limiter(10, 60_000);
		for (int i = 0; i < 10; i++) assertTrue(l.allow("s1", 1000 + i));
		assertFalse(l.allow("s1", 2000));
		assertTrue(l.allow("s2", 2000), "other staff unaffected");
		assertTrue(l.allow("s1", 62_000));
	}

	@Test
	void boxOfficeIsAGrantedRoleThatSellsButIsCheckedServerSide() {
		assertEquals("box_office", PhonelessRules.staffRole("Box Office"));
		assertEquals("scanner", PhonelessRules.staffRole(null));
		assertEquals("scanner", PhonelessRules.staffRole("staff"));
		assertThrows(IllegalArgumentException.class, () -> PhonelessRules.staffRole("admin"));
		assertTrue(DoorTill.allowed("box_office"));
		assertTrue(DoorTill.allowed("supervisor"));
		assertFalse(DoorTill.allowed("scanner"));
		assertTrue(AccessPolicy.isGateStaff("box_office"));
	}

	@Test
	void reconciliationSplitsBySaDaySellerAndTender() {
		// 23:30 UTC on 31 Oct is 01:30 on 1 Nov in SA.
		List<PhonelessRules.Sale> sales = List.of(
				new PhonelessRules.Sale(Instant.parse("2026-10-31T20:00:00Z"), "Sipho", "cash", new BigDecimal("150.00"), 1),
				new PhonelessRules.Sale(Instant.parse("2026-10-31T21:00:00Z"), "Sipho", "card", new BigDecimal("300.00"), 2),
				new PhonelessRules.Sale(Instant.parse("2026-10-31T23:30:00Z"), "Sipho", "cash", new BigDecimal("150.00"), 1),
				new PhonelessRules.Sale(Instant.parse("2026-10-31T20:10:00Z"), "Lerato", "cash", new BigDecimal("100.00"), 1));
		List<Map<String, Object>> rows = PhonelessRules.reconcile(sales);
		assertEquals(3, rows.size());
		Map<String, Object> first = rows.stream().filter(r -> r.get("day").equals("2026-10-31") && r.get("seller").equals("Sipho")).findFirst().orElseThrow();
		assertEquals(new BigDecimal("150.00"), first.get("cash"));
		assertEquals(new BigDecimal("300.00"), first.get("card"));
		assertEquals(3, first.get("tickets"));
		assertEquals(new BigDecimal("400.00"), PhonelessRules.total(rows, "cash"));
		assertEquals(new BigDecimal("300.00"), PhonelessRules.total(rows, "card"));
	}

	@Test
	void pdfRendersOnePagePerTicket() {
		byte[] pdf = TicketPdf.render(List.of(
				new TicketPdf.Page("Gospel Night", "Sun 2 Nov 17:00", "Pretoria", "General", "Thandi M.", "VLA1", null,
						PhonelessRules.printToken(SECRET, "t1", "e1", "n1")),
				new TicketPdf.Page("Gospel Night", "Sun 2 Nov 17:00", "Pretoria", "VIP", "Sipho K.", "VLA2", "A12",
						PhonelessRules.printToken(SECRET, "t2", "e1", "n2"))));
		String head = new String(pdf, 0, 5);
		assertEquals("%PDF-", head);
		String text = new String(pdf, java.nio.charset.StandardCharsets.ISO_8859_1);
		assertTrue(text.contains("/Count 2"), "two pages");
	}
}
