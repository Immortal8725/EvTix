package za.vula.api.ops;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ScaleTest {
	@Test
	void surgeWindowSlides() {
		SurgeMath m = new SurgeMath(10_000);
		for (int i = 0; i < 5; i++) m.hit(1_000 + i);
		assertEquals(5, m.count(5_000));
		assertEquals(6, m.hit(10_500));
		assertEquals(1, m.count(20_001));
	}

	@Test
	void batchSizeIsBounded() {
		assertEquals(10, SurgeMath.batchFor(3));
		assertEquals(100, SurgeMath.batchFor(200));
		assertEquals(500, SurgeMath.batchFor(100_000));
	}

	@Test
	void cartsLockInOneOrder() {
		List<Map<String, Object>> a = List.of(Map.of("ticketTypeId", "b"), Map.of("ticketTypeId", "a"));
		List<Map<String, Object>> b = List.of(Map.of("ticketTypeId", "a"), Map.of("ticketTypeId", "b"));
		assertEquals(LockOrder.sortByType(a), LockOrder.sortByType(b));
		assertEquals("a", LockOrder.sortByType(a).get(0).get("ticketTypeId"));
	}

	@Test
	void refusalReasonsAreBucketed() {
		assertEquals("sold_out", OpsMetrics.reason("General does not have 2 tickets left"));
		assertEquals("queue", OpsMetrics.reason("Join the drop queue before checkout"));
		assertEquals("waitlist_hold", OpsMetrics.reason("held for people on the waiting list"));
		assertEquals("other", OpsMetrics.reason(null));
	}
}
