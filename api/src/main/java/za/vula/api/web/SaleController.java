package za.vula.api.web;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;
import za.vula.api.service.SaleService;

@RestController
@RequestMapping("/api/v1/organizer")
@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
public class SaleController {
	private final SaleService sales;
	private final AuthService auth;

	public SaleController(SaleService sales, AuthService auth) {
		this.sales = sales;
		this.auth = auth;
	}

	private User current() {
		return auth.require(AuthUser.current().id());
	}

	@PutMapping("/ticket-types/{id}/sale")
	public Map<String, Object> set(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return sales.setSale(current(), id, body);
	}

	@DeleteMapping("/ticket-types/{id}/sale")
	public Map<String, Object> end(@PathVariable UUID id) {
		return sales.endSale(current(), id);
	}

	@GetMapping("/events/{id}/sale-audience")
	public Map<String, Object> audience(@PathVariable UUID id) {
		return sales.audienceView(current(), id);
	}

	@PostMapping("/events/{id}/sale-notice")
	public Map<String, Object> notifySale(@PathVariable UUID id) {
		return sales.notifySale(current(), id);
	}
}
