package za.vula.api.onsale;

import java.util.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.common.ApiException;
import za.vula.api.ops.AlertMonitor;
import za.vula.api.ops.DegradeState;
import za.vula.api.ops.OpsAlerts;
import za.vula.api.repo.EventRepo;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class OnSaleController {
	private final OnSaleService onsale;
	private final AuthService auth;
	private final EventRepo events;
	private final BotGuard bots;
	private final OpsAlerts alerts;
	private final AlertMonitor monitor;
	private final DegradeState degrade;

	public OnSaleController(OnSaleService onsale, AuthService auth, EventRepo events, BotGuard bots, OpsAlerts alerts, AlertMonitor monitor,
			DegradeState degrade) {
		this.onsale = onsale;
		this.auth = auth;
		this.events = events;
		this.bots = bots;
		this.alerts = alerts;
		this.monitor = monitor;
		this.degrade = degrade;
	}

	@PutMapping("/organizer/events/{id}/big-onsale")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN','SUPER_ADMIN')")
	public Map<String, Object> schedule(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return onsale.schedule(auth.require(AuthUser.current().id()), id, body);
	}

	@GetMapping("/events/{id}/onsale")
	public Map<String, Object> view(@PathVariable UUID id) {
		return OnSaleService.view(events.findById(id).orElseThrow(() -> ApiException.notFound("Event not found")));
	}

	/** One signed token per app install or browser; sent as X-Device-Token on big on-sales. */
	@PostMapping("/device-token")
	public Map<String, Object> deviceToken() {
		auth.require(AuthUser.current().id());
		return bots.issue();
	}

	/** Public: lets the web and apps show a friendly banner instead of errors. */
	@GetMapping("/status")
	public Map<String, Object> status() {
		return Map.of("readOnly", degrade.readOnly(), "message", degrade.readOnly() ? DegradeState.MESSAGE : "",
				"turnstileSiteKeyNeeded", bots.turnstileOn());
	}

	@GetMapping("/super/ops/dashboard")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> dashboard() {
		var r = monitor.last();
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("reading", Map.of("p95Ms", Math.round(r.p95Ms()), "errorRate", r.errorRate(), "poolActive", r.poolActive(), "poolMax", r.poolMax(),
				"queueWaiting", r.queueWaiting(), "dbMs", Math.round(r.dbMs())));
		m.put("limits", Map.of("p95Ms", za.vula.api.ops.AlertRules.P95_LIMIT_MS, "errorRate", za.vula.api.ops.AlertRules.ERROR_LIMIT,
				"poolShare", za.vula.api.ops.AlertRules.POOL_LIMIT, "queueWaiting", za.vula.api.ops.AlertRules.QUEUE_LIMIT, "dbMs",
				za.vula.api.ops.AlertRules.DB_LIMIT_MS, "warnAt", za.vula.api.ops.AlertRules.WARN));
		m.put("readOnly", degrade.readOnly());
		m.put("readOnlyReason", degrade.reason());
		List<Map<String, Object>> list = new ArrayList<>();
		alerts.recent().forEach(a -> list.add(Map.of("kind", a.getKind(), "level", a.getLevel(), "message", a.getMessage(), "at", a.getCreatedAt())));
		m.put("alerts", list);
		List<Map<String, Object>> upcoming = new ArrayList<>();
		for (var e : events.findByBigOnsaleTrue()) upcoming.add(Map.of("id", e.getId(), "title", e.getTitle(), "onsale", OnSaleService.view(e)));
		m.put("bigOnsales", upcoming);
		return m;
	}

	@PutMapping("/super/ops/read-only")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> readOnly(@RequestBody Map<String, Object> body) {
		degrade.manual(Boolean.parseBoolean(String.valueOf(body.get("on"))));
		return Map.of("readOnly", degrade.readOnly());
	}
}
