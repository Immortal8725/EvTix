package za.vula.api.growth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;

class GrowthRulesTest {
	@Test
	void utmIsCleaned() {
		assertThat(GrowthRules.utm(" Instagram <x> ", 60)).isEqualTo("instagramx");
		assertThat(GrowthRules.utm("   ", 60)).isNull();
		assertThat(GrowthRules.sourceLabel(null)).isEqualTo("direct");
	}

	@Test
	void campaignChecks() {
		OffsetDateTime now = OffsetDateTime.parse("2026-10-29T10:00:00+02:00");
		assertThat(GrowthRules.problem("email", "", "Hi", null, now)).contains("subject");
		assertThat(GrowthRules.problem("sms", null, "x".repeat(500), null, now)).contains("480");
		assertThat(GrowthRules.problem("sms", null, "Hi", now.minusHours(2), now)).contains("One campaign a day");
		assertThat(GrowthRules.problem("sms", null, "Hi", now.minusHours(25), now)).isNull();
		assertThatThrownBy(() -> GrowthRules.channel("fax")).isInstanceOf(IllegalArgumentException.class);
	}

	@Test
	void optOutIsAlwaysThere() {
		assertThat(GrowthRules.withOptOut("sms", "Jazz Club", "Doors at 7")).isEqualTo("Jazz Club: Doors at 7 Reply STOP to opt out.");
		assertThat(GrowthRules.withOptOut("email", "Jazz Club", "Hi")).contains("Unsubscribe");
	}

	@Test
	void trendingAndFeatured() {
		assertThat(GrowthRules.trendingScore(10, 10, 0)).isGreaterThan(GrowthRules.trendingScore(0, 20, 0));
		assertThat(GrowthRules.featuredPrice(1)).isEqualByComparingTo("499");
		assertThat(GrowthRules.featuredPrice(4)).isEqualByComparingTo("1596.80");
		assertThatThrownBy(() -> GrowthRules.featuredPrice(9)).isInstanceOf(IllegalArgumentException.class);
	}
}
