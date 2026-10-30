package za.vula.api.campus;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import za.vula.api.common.ApiException;

/** Society and organisation profile rules: who may manage, and what a profile may contain. */
public final class SocietyProfile {
	public static final Set<String> KINDS = Set.of("society", "church", "organisation", "sport");

	private SocietyProfile() {
	}

	public static boolean canManage(String role) {
		return "lead".equals(role) || "admin".equals(role);
	}

	public static Map<String, Object> clean(Map<String, Object> b) {
		Map<String, Object> out = new HashMap<>();
		String kind = str(b.get("kind"), 20);
		kind = kind == null ? "society" : kind.toLowerCase(Locale.ROOT);
		if (!KINDS.contains(kind)) throw ApiException.bad("Pick society, church, organisation or sport");
		out.put("kind", kind);
		out.put("about", str(b.get("about"), 600));
		out.put("logo", url(b.get("logoUrl"), 700));
		String wa = url(b.get("whatsappUrl"), 300);
		if (wa != null && !(wa.startsWith("https://chat.whatsapp.com/") || wa.startsWith("https://wa.me/"))) {
			throw ApiException.bad("Use a WhatsApp group or wa.me link");
		}
		out.put("whatsapp", wa);
		String ig = str(b.get("instagram"), 60);
		if (ig != null) {
			ig = ig.replaceFirst("^@", "");
			if (!ig.matches("[A-Za-z0-9._]{1,30}")) throw ApiException.bad("That Instagram handle doesn't look right");
		}
		out.put("instagram", ig);
		out.put("website", url(b.get("website"), 300));
		return out;
	}

	public static Map<String, Object> view(Map<String, Object> s) {
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("kind", s.getOrDefault("kind", "society"));
		out.put("about", s.get("about"));
		out.put("logoUrl", s.get("logo_url"));
		out.put("whatsappUrl", s.get("whatsapp_url"));
		out.put("instagram", s.get("instagram"));
		out.put("website", s.get("website"));
		return out;
	}

	private static String str(Object o, int max) {
		if (o == null) return null;
		String s = o.toString().trim();
		if (s.isEmpty()) return null;
		if (s.length() > max) throw ApiException.bad("That's too long (max " + max + " characters)");
		return s;
	}

	private static String url(Object o, int max) {
		String s = str(o, max);
		if (s != null && !s.startsWith("https://")) throw ApiException.bad("Links must start with https://");
		return s;
	}
}
