package za.vula.api.applications;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import za.vula.api.domain.User;

/**
 * "My applications": the signed-in person's own organiser application and role requests, with status and the
 * reason when declined. Only ever reads rows for the caller's user id; never who decided.
 */
@Service
public class ApplicationsService {
	private final NamedParameterJdbcTemplate db;

	public ApplicationsService(NamedParameterJdbcTemplate db) {
		this.db = db;
	}

	public Map<String, Object> mine(User user) {
		MapSqlParameterSource p = new MapSqlParameterSource("u", user.getId());
		List<String> held = user.grantedRoles();
		// Latest request per role.
		List<Map<String, Object>> requests = db.queryForList("SELECT DISTINCT ON (role) id, role, status, note, decision_note, "
				+ "created_at, decided_at FROM role_requests WHERE user_id = :u ORDER BY role, created_at DESC", p);
		Map<String, Object> organiser = db.queryForList("SELECT id, business_name, status, rejection_reason, created_at, "
				+ "approved_at, updated_at FROM organizers WHERE user_id = :u", p).stream().findFirst().orElse(null);

		List<Map<String, Object>> out = new ArrayList<>();
		Map<String, Object> orgRequest = requests.stream().filter(r -> "organizer".equals(r.get("role"))).findFirst().orElse(null);
		if (organiser != null || orgRequest != null) {
			String businessStatus = organiser == null ? "pending_review" : str(organiser.get("status"));
			String status = ApplicationRules.organiserStatus(businessStatus,
					orgRequest == null ? null : str(orgRequest.get("status")), held.contains("organizer"));
			String reason = null;
			if (ApplicationRules.DECLINED.equals(status)) {
				reason = organiser != null && ApplicationRules.DECLINED.equals(ApplicationRules.normalise(businessStatus))
						? str(organiser.get("rejection_reason")) : orgRequest == null ? null : str(orgRequest.get("decision_note"));
			}
			Map<String, Object> m = card("organizer", status, reason,
					organiser != null ? organiser.get("created_at") : orgRequest.get("created_at"),
					ApplicationRules.APPROVED.equals(status) ? (organiser != null && organiser.get("approved_at") != null
							? organiser.get("approved_at") : orgRequest == null ? null : orgRequest.get("decided_at"))
							: ApplicationRules.DECLINED.equals(status) ? (organiser != null ? organiser.get("updated_at") : orgRequest.get("decided_at")) : null);
			if (organiser != null) m.put("businessName", organiser.get("business_name"));
			m.put("businessReview", organiser == null ? null : ApplicationRules.normalise(businessStatus));
			m.put("roleReview", held.contains("organizer") ? ApplicationRules.APPROVED
					: orgRequest == null ? null : ApplicationRules.normalise(str(orgRequest.get("status"))));
			out.add(m);
		}
		for (Map<String, Object> r : requests) {
			String role = str(r.get("role"));
			if ("organizer".equals(role)) continue;
			String status = held.contains(role) ? ApplicationRules.APPROVED : ApplicationRules.normalise(str(r.get("status")));
			out.add(card(role, status, ApplicationRules.DECLINED.equals(status) ? str(r.get("decision_note")) : null,
					r.get("created_at"), r.get("decided_at")));
		}
		Map<String, Object> res = new LinkedHashMap<>();
		res.put("applications", out);
		res.put("roles", held);
		return res;
	}

	private static Map<String, Object> card(String role, String status, String reason, Object submittedAt, Object decidedAt) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("role", role);
		m.put("label", ApplicationRules.label(role));
		m.put("status", status);
		m.put("reason", reason == null || reason.isBlank() ? null : reason);
		m.put("submittedAt", submittedAt);
		m.put("decidedAt", ApplicationRules.PENDING.equals(status) ? null : decidedAt);
		m.put("nextStep", ApplicationRules.nextStep(role, status));
		m.put("canReapply", ApplicationRules.canReapply(status));
		return m;
	}

	private static String str(Object o) {
		return o == null ? null : o.toString();
	}
}
