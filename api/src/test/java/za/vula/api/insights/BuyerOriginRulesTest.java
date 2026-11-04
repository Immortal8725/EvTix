package za.vula.api.insights;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import org.junit.jupiter.api.Test;
import za.vula.api.insights.BuyerOriginRules.Bucket;
import za.vula.api.insights.BuyerOriginRules.Row;

class BuyerOriginRulesTest {
	@Test
	void smallCitiesFoldIntoProvinceThenOther() {
		List<Row> rows = List.of(new Row("soweto ", "Gauteng", 12), new Row("Soweto", "gauteng", 3), new Row("Midrand", "Gauteng", 4),
				new Row("Tembisa", "Gauteng", 7), new Row("Durban", "KwaZulu-Natal", 6), new Row(null, null, 5), new Row("Polokwane", "Limpopo", 2));
		List<Bucket> b = BuyerOriginRules.buckets(rows, 10);
		assertEquals(new Bucket("city", "Soweto", "Gauteng", 15), b.get(0));
		assertEquals(new Bucket("other", BuyerOriginRules.OTHER, null, 13), b.get(1));
		assertEquals(new Bucket("province", "Gauteng", "Gauteng", 11), b.get(2));
		assertEquals(3, b.size());
		assertEquals(0, BuyerOriginRules.hidden(rows, b));
		assertTrue(b.stream().allMatch(x -> x.buyers() >= 10));
	}

	@Test
	void tooFewBuyersShowsNothing() {
		List<Row> rows = List.of(new Row("Mthatha", "Eastern Cape", 3), new Row(null, null, 2));
		List<Bucket> b = BuyerOriginRules.buckets(rows, 10);
		assertTrue(b.isEmpty());
		assertEquals(5, BuyerOriginRules.hidden(rows, b));
	}

	@Test
	void minimumNeverBelowFloor() {
		assertEquals(10, BuyerOriginRules.min(null));
		assertEquals(5, BuyerOriginRules.min("1"));
		assertEquals(25, BuyerOriginRules.min("25"));
		assertEquals(10, BuyerOriginRules.min("abc"));
	}
}
