package za.vula.api.campus;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * City centres for South African cities and towns. Used only to place an event on the heat layer when it has no
 * pinned or geocoded point. A centre is a fallback for the glow; it is never shown as a venue pin and never saved
 * on the event.
 */
public final class CityCentroids {
	private static final Map<String, double[]> CENTRES = new HashMap<>();
	private static final Map<String, String> ALIASES = new HashMap<>();

	static {
		put("johannesburg", -26.2041, 28.0473);
		put("pretoria", -25.7479, 28.2293);
		put("cape town", -33.9249, 18.4241);
		put("durban", -29.8587, 31.0218);
		put("soweto", -26.2678, 27.8585);
		put("alexandra", -26.1036, 28.0969);
		put("sandton", -26.1076, 28.0567);
		put("centurion", -25.8603, 28.1894);
		put("midrand", -25.9992, 28.1263);
		put("soshanguve", -25.5195, 28.0993);
		put("ga-rankuwa", -25.6167, 28.0000);
		put("mamelodi", -25.7137, 28.3564);
		put("hammanskraal", -25.4000, 28.2833);
		put("randburg", -26.0936, 28.0063);
		put("roodepoort", -26.1625, 27.8725);
		put("krugersdorp", -26.1000, 27.7667);
		put("benoni", -26.1885, 28.3208);
		put("boksburg", -26.2125, 28.2625);
		put("germiston", -26.2178, 28.1672);
		put("springs", -26.2500, 28.4000);
		put("vereeniging", -26.6731, 27.9261);
		put("vanderbijlpark", -26.7000, 27.8333);
		put("gqeberha", -33.9608, 25.6022);
		put("east london", -33.0153, 27.9116);
		put("bloemfontein", -29.0852, 26.1596);
		put("pietermaritzburg", -29.6006, 30.3794);
		put("polokwane", -23.9045, 29.4689);
		put("mbombela", -25.4753, 30.9694);
		put("kimberley", -28.7282, 24.7499);
		put("rustenburg", -25.6676, 27.2421);
		put("potchefstroom", -26.7145, 27.0970);
		put("stellenbosch", -33.9321, 18.8602);
		put("paarl", -33.7342, 18.9621);
		put("george", -33.9630, 22.4617);
		put("mthatha", -31.5889, 28.7844);
		put("richards bay", -28.7830, 32.0377);
		put("mahikeng", -25.8650, 25.6442);
		put("upington", -28.4478, 21.2561);
		put("welkom", -27.9774, 26.7351);
		put("emalahleni", -25.8728, 29.2332);
		put("makhanda", -33.3100, 26.5200);
		put("umhlanga", -29.7266, 31.0848);
		put("pinetown", -29.8167, 30.8667);
		put("hermanus", -34.4187, 19.2345);
		put("knysna", -34.0356, 23.0465);
		put("sun city", -25.3400, 27.0900);
		alias("tshwane", "pretoria");
		alias("joburg", "johannesburg");
		alias("jozi", "johannesburg");
		alias("jhb", "johannesburg");
		alias("port elizabeth", "gqeberha");
		alias("nelspruit", "mbombela");
		alias("witbank", "emalahleni");
		alias("grahamstown", "makhanda");
		alias("ethekwini", "durban");
		alias("cpt", "cape town");
		alias("capetown", "cape town");
	}

	private CityCentroids() {}

	private static void put(String city, double lat, double lng) {
		CENTRES.put(city, new double[] { lat, lng });
	}

	private static void alias(String name, String city) {
		ALIASES.put(name, city);
	}

	public static String key(String city) {
		if (city == null) {
			return "";
		}
		String k = city.trim().toLowerCase(Locale.ROOT);
		return ALIASES.getOrDefault(k, k);
	}

	/** {lat, lng} for a known city, or null. An unknown city is never guessed. */
	public static double[] lookup(String city) {
		double[] c = CENTRES.get(key(city));
		return c == null ? null : c.clone();
	}
}
