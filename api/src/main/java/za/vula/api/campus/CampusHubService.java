package za.vula.api.campus;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;

/** Private university hub for students with that verified affiliation. */
@Service
public class CampusHubService {
	private final NamedParameterJdbcTemplate db;

	public CampusHubService(NamedParameterJdbcTemplate db) {
		this.db = db;
	}

	public Map<String, Object> hub(String slug, User viewer) {
		String campus = CampusHubRules.campus(slug).orElse(null);
		if (campus == null || !CampusAccess.allowsDiscovery(campus, viewer != null && viewer.isCampusVerified(),
				viewer == null ? null : viewer.getCampus())) {
			throw ApiException.notFound("Campus hub is not available to this account");
		}
		MapSqlParameterSource p = new MapSqlParameterSource("c", campus);
		List<Map<String, Object>> societies = db.queryForList("""
				SELECT s.id, s.name, s.slug, s.about, s.kind, s.logo_url AS "logoUrl", s.whatsapp_url AS "whatsappUrl", s.instagram, s.website,
				  (SELECT COUNT(*) FROM society_members m WHERE m.society_id = s.id) AS members
				FROM campus_societies s WHERE s.campus = :c AND s.status = 'approved' ORDER BY members DESC, s.name LIMIT 100""", p);
		List<Map<String, Object>> events = db.queryForList("""
				SELECT e.id, e.title, e.slug, e.category, e.venue_name AS venue, e.start_date_time AS "startDateTime", e.banner_image_url AS "bannerUrl",
				  e.attendance_register AS "attendance", e.listing_type AS "listingType", s.name AS society, s.kind AS "societyKind",
				  (SELECT MIN(t.price) FROM ticket_types t WHERE t.event_id = e.id AND t.is_active) AS "minPrice"
				FROM events e LEFT JOIN campus_societies s ON s.id = e.society_id
				  AND s.status = 'approved' AND lower(trim(s.campus)) = lower(:c)
				WHERE e.status = 'published' AND e.cancelled_at IS NULL AND e.end_date_time > NOW()
				  AND (
				    EXISTS (SELECT 1 FROM unnest(string_to_array(coalesce(e.campus, ''), ',')) AS tag(name)
				      WHERE lower(trim(tag.name)) = lower(:c))
				    OR (nullif(trim(e.campus), '') IS NULL AND s.status = 'approved' AND lower(trim(s.campus)) = lower(:c))
				  )
				ORDER BY e.start_date_time LIMIT 120""", p);
		List<Map<String, Object>> society = new ArrayList<>(), faith = new ArrayList<>(), free = new ArrayList<>(), attendance = new ArrayList<>();
		for (Map<String, Object> e : events) {
			if (e.get("society") != null) society.add(e);
			if ("church".equals(e.get("societyKind")) || CampusHubRules.faith((String) e.get("category"), (String) e.get("title"))) faith.add(e);
			// External listings have no Azantix price, so they never land in the "Free" tab.
			if (!"external".equals(e.get("listingType")) && CampusHubRules.free((BigDecimal) e.get("minPrice"))) free.add(e);
			if (Boolean.TRUE.equals(e.get("attendance"))) {
				Map<String, Object> a = new LinkedHashMap<>();
				a.put("id", e.get("id"));
				a.put("title", e.get("title"));
				a.put("startDateTime", e.get("startDateTime"));
				a.put("link", CampusHubRules.attendanceLink(String.valueOf(e.get("id"))));
				attendance.add(a);
			}
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("campus", campus);
		out.put("events", events);
		out.put("societies", societies);
		out.put("societyEvents", society);
		out.put("faithEvents", faith);
		out.put("freeEvents", free);
		out.put("attendance", attendance);
		return out;
	}
}
