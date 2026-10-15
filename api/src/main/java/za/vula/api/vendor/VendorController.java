package za.vula.api.vendor;

import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class VendorController {
	private final VendorService vendors;

	public VendorController(VendorService vendors) {
		this.vendors = vendors;
	}

	@GetMapping("/vendor/trades")
	public Map<String, Object> trades() {
		return VendorService.trades();
	}

	@GetMapping("/vendor/me")
	@PreAuthorize("hasRole('VENDOR')")
	public Map<String, Object> me() {
		return vendors.overview();
	}

	@PutMapping("/vendor/me")
	@PreAuthorize("hasRole('VENDOR')")
	public Map<String, Object> save(@RequestBody Map<String, Object> body) {
		return vendors.saveProfile(body);
	}

	@GetMapping("/vendor/briefs")
	@PreAuthorize("hasRole('VENDOR')")
	public Map<String, Object> briefs(@RequestParam(required = false) String trade) {
		return vendors.briefs(trade);
	}

	@GetMapping("/vendor/bids")
	@PreAuthorize("hasRole('VENDOR')")
	public Map<String, Object> bids() {
		return vendors.myBids();
	}

	@PutMapping("/vendor/bids/{id}")
	@PreAuthorize("hasRole('VENDOR')")
	public Map<String, Object> edit(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return vendors.updateBid(id, body);
	}

	@PostMapping("/vendor/bids/{id}/withdraw")
	@PreAuthorize("hasRole('VENDOR')")
	public Map<String, Object> withdraw(@PathVariable UUID id) {
		return vendors.withdrawBid(id);
	}

	@GetMapping("/vendor/work")
	@PreAuthorize("hasRole('VENDOR')")
	public Map<String, Object> work() {
		return vendors.work();
	}

	@GetMapping("/organizer/jobs")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> myBriefs() {
		return vendors.organiserBriefs();
	}
}
