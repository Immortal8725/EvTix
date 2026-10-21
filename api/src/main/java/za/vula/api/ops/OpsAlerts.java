package za.vula.api.ops;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import za.vula.api.domain.OpsAlert;
import za.vula.api.domain.User;
import za.vula.api.repo.OpsAlertRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.service.NotifyService;

/** Stores an alert, logs it and tells super admins by email and in-app (WhatsApp once they opt in). De-duplicated. */
@Component
public class OpsAlerts {
	private static final Logger log = LoggerFactory.getLogger(OpsAlerts.class);
	private final OpsAlertRepo repo;
	private final UserRepo users;
	private final NotifyService notify;
	private final Map<String, String> lastLevel = new ConcurrentHashMap<>();
	private final Map<String, Long> lastSent = new ConcurrentHashMap<>();

	public OpsAlerts(OpsAlertRepo repo, UserRepo users, NotifyService notify) {
		this.repo = repo;
		this.users = users;
		this.notify = notify;
	}

	public boolean raise(String kind, String level, double value, double threshold, UUID eventId, String message) {
		String key = kind + ":" + (eventId == null ? "" : eventId);
		long now = System.currentTimeMillis();
		if (!AlertRules.shouldSend(lastLevel.get(key), lastSent.getOrDefault(key, 0L), level, now)) return false;
		lastLevel.put(key, level);
		lastSent.put(key, now);
		OpsAlert a = new OpsAlert();
		a.setKind(kind);
		a.setLevel(level);
		a.setValue(BigDecimal.valueOf(value).setScale(2, java.math.RoundingMode.HALF_UP));
		a.setThreshold(BigDecimal.valueOf(threshold).setScale(2, java.math.RoundingMode.HALF_UP));
		a.setEventId(eventId);
		a.setMessage(message);
		try {
			repo.save(a);
		} catch (RuntimeException e) {
			log.warn("ops.alert not stored (database trouble)");
		}
		log.warn("ops.alert level={} kind={} {}", level, kind, message);
		try {
			for (User u : users.findByRoleIn(List.of("super_admin"))) {
				notify.inApp(u, "ops_alert", "[" + level.toUpperCase() + "] " + message);
				notify.email(u, "ops_alert", "[" + level.toUpperCase() + "] " + message);
			}
		} catch (RuntimeException e) {
			log.warn("ops.alert notify failed: {}", e.getClass().getSimpleName());
		}
		return true;
	}

	public List<OpsAlert> recent() {
		return repo.findTop50ByOrderByCreatedAtDesc();
	}
}
