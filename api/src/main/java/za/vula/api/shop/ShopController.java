package za.vula.api.shop;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import za.vula.api.security.AuthUser;

@RestController
@RequestMapping("/api/v1/shops")
public class ShopController {
	private final ShopService shops;

	public ShopController(ShopService shops) {
		this.shops = shops;
	}

	@GetMapping
	public Map<String, Object> browse(
			@RequestParam(required = false) String type,
			@RequestParam(required = false) String city,
			@RequestParam(required = false) String q,
			@RequestParam(required = false) Integer guests,
			@RequestParam(required = false) Integer neededWithinHours,
			@RequestParam(required = false, defaultValue = "false") boolean urgentOnly,
			@RequestParam(required = false) String sector,
			@RequestParam(required = false) String subCategory) {
		UUID viewerId = AuthUser.optional().map(AuthUser::id).orElse(null);
		List<Map<String, Object>> list = shops.browseShops(type, city, q, guests, neededWithinHours, urgentOnly, viewerId, sector, subCategory);
		return Map.of("shops", list, "total", list.size());
	}

	/** The signed-in user's saved Services & Shops shortlist, newest saved first. */
	@GetMapping("/saved")
	public Map<String, Object> saved() {
		AuthUser user = AuthUser.current();
		List<Map<String, Object>> list = shops.savedShops(user.id());
		return Map.of("shops", list, "total", list.size());
	}

	@GetMapping("/me")
	public Map<String, Object> myShops() {
		AuthUser user = AuthUser.current();
		List<Map<String, Object>> list = shops.myShops(user.id());
		return Map.of("shops", list, "hasShop", !list.isEmpty());
	}

	@GetMapping("/{slug}")
	public Map<String, Object> detail(@PathVariable String slug) {
		UUID viewerId = AuthUser.optional().map(AuthUser::id).orElse(null);
		return shops.getShopBySlug(slug, viewerId);
	}

	@PostMapping
	public Map<String, Object> create(@RequestBody ShopService.UpsertShopRequest req) {
		AuthUser user = AuthUser.current();
		return shops.createShop(user.id(), req);
	}

	@PutMapping("/{id}")
	public Map<String, Object> update(@PathVariable UUID id, @RequestBody ShopService.UpsertShopRequest req) {
		AuthUser user = AuthUser.current();
		return shops.updateShop(user.id(), user.isAdmin(), id, req);
	}

	@PostMapping("/{id}/items")
	public Map<String, Object> addItem(@PathVariable UUID id, @RequestBody ShopService.UpsertItemRequest req) {
		AuthUser user = AuthUser.current();
		return shops.addItem(user.id(), user.isAdmin(), id, req);
	}

	@PutMapping("/{id}/items/{itemId}")
	public Map<String, Object> updateItem(
			@PathVariable UUID id,
			@PathVariable UUID itemId,
			@RequestBody ShopService.UpsertItemRequest req) {
		AuthUser user = AuthUser.current();
		return shops.updateItem(user.id(), user.isAdmin(), id, itemId, req);
	}

	@DeleteMapping("/{id}/items/{itemId}")
	public Map<String, Object> deleteItem(@PathVariable UUID id, @PathVariable UUID itemId) {
		AuthUser user = AuthUser.current();
		return shops.deleteItem(user.id(), user.isAdmin(), id, itemId);
	}

	/** Toggles saving this Service/Shop to the signed-in user's shortlist. */
	@PostMapping("/{id}/save")
	public Map<String, Object> toggleSave(@PathVariable UUID id) {
		AuthUser user = AuthUser.current();
		return shops.toggleSave(user.id(), id);
	}

	@PostMapping("/{id}/ratings")
	public Map<String, Object> rate(@PathVariable UUID id, @RequestBody ShopService.RateShopRequest req) {
		AuthUser user = AuthUser.current();
		return shops.rateShop(user.id(), id, req);
	}
}
