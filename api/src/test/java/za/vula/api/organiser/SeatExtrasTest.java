package za.vula.api.organiser;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class SeatExtrasTest {
	static SeatExtras.Row row(String sec, int order, int idx, String pattern) {
		List<SeatExtras.Spot> s = new ArrayList<>();
		for (int i = 0; i < pattern.length(); i++) {
			char c = pattern.charAt(i);
			s.add(new SeatExtras.Spot(sec + idx + "-" + (i + 1), i + 1, c == '.' || c == 'w', c == 'w'));
		}
		return new SeatExtras.Row(sec, order, idx, s);
	}

	@Test
	void picksFrontRowCentre() {
		var rows = List.of(row("A", 0, 0, "x..x....x"), row("A", 0, 1, ".........."));
		assertThat(SeatExtras.best(rows, 2, null, false)).containsExactly("A0-5", "A0-6");
	}

	@Test
	void fallsBackToNextRowAndAvoidsStrandingOneSeat() {
		var rows = List.of(row("A", 0, 0, "x.x.x"), row("A", 0, 1, "....."));
		assertThat(SeatExtras.best(rows, 3, null, false)).containsExactly("A1-1", "A1-2", "A1-3");
	}

	@Test
	void sectionFilterWheelchairAndNone() {
		var rows = List.of(row("A", 0, 0, "...."), row("B", 1, 0, "w..."));
		assertThat(SeatExtras.best(rows, 2, "B", false)).containsExactly("B0-3", "B0-4");
		assertThat(SeatExtras.best(rows, 1, null, true)).containsExactly("B0-1");
		assertThat(SeatExtras.best(rows, 5, null, false)).isEmpty();
	}

	@Test
	void shapeIsClampedAndValidated() {
		Map<String, Object> s = SeatExtras.shape("curved", 250, -90, true);
		assertThat(s).containsEntry("shape", "curved").containsEntry("curve", 100).containsEntry("angle", -45).containsEntry("mirror", true);
		assertThat(SeatExtras.shape(null, 50, 0, null)).containsEntry("shape", "rows").containsEntry("curve", 0);
		assertThatThrownBy(() -> SeatExtras.shape("circle", 0, 0, false)).isInstanceOf(IllegalArgumentException.class);
	}

	@Test
	void seatActions() {
		assertThat(SeatExtras.apply("block", "available", null, null, null, "broken").status()).isEqualTo("blocked");
		assertThat(SeatExtras.apply("hold", "available", null, null, null, "Sponsor").status()).isEqualTo("reserved");
		assertThat(SeatExtras.apply("release", "reserved", null, null, null, null).status()).isEqualTo("available");
		assertThat(SeatExtras.apply("wheelchair", "available", null, null, null, null).tag()).isEqualTo("wheelchair");
		assertThat(SeatExtras.apply("price", "available", null, null, new BigDecimal("350"), null).price()).isEqualByComparingTo("350.00");
		assertThatThrownBy(() -> SeatExtras.apply("block", "sold", null, null, null, null)).isInstanceOf(IllegalStateException.class);
		assertThatThrownBy(() -> SeatExtras.apply("price", "available", null, null, new BigDecimal("-1"), null)).isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> SeatExtras.apply("melt", "available", null, null, null, null)).isInstanceOf(IllegalArgumentException.class);
	}

	@Test
	void buyersNeverSeeWhySeatIsUnavailable() {
		assertThat(SeatExtras.publicStatus("blocked")).isEqualTo("unavailable");
		assertThat(SeatExtras.publicStatus("reserved")).isEqualTo("unavailable");
		assertThat(SeatExtras.priceOf(null, BigDecimal.TEN)).isEqualTo(BigDecimal.TEN);
	}

	@Test
	void layoutKeepsShape() {
		String json = SeatPlan.layout(Map.of("x", 10, "y", 20, "kind", "rows", "shape", "curved", "curve", 60, "angle", 15, "mirror", true));
		assertThat(json).contains("\"shape\":\"curved\"").contains("\"curve\":60").contains("\"angle\":15");
	}
}
