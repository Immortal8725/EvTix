package za.vula.api.admin;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/**
 * Super Admin Power BI-style analytics endpoints (/api/v1/admin/bi/**).
 * Server-side role enforcement via @PreAuthorize and AdminService DB role verification.
 */
@RestController
@RequestMapping("/api/v1/admin/bi")
public class AdminBiController {
	private final AdminBiService bi;

	public AdminBiController(AdminBiService bi) {
		this.bi = bi;
	}

	@GetMapping("/overview")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> overview(
			@RequestParam(defaultValue = "30d") String range,
			@RequestParam(required = false) String city) {
		return bi.overview(range, city);
	}

	@GetMapping(value = "/export.csv", produces = "text/csv; charset=utf-8")
	@PreAuthorize("hasRole('ADMIN')")
	public ResponseEntity<byte[]> exportCsv(
			@RequestParam(defaultValue = "revenue") String dataset,
			@RequestParam(defaultValue = "30d") String range,
			@RequestParam(required = false) String city) {
		String safeDataset = dataset == null ? "revenue" : dataset.replaceAll("[^a-zA-Z0-9_-]", "");
		String safeRange = range == null ? "30d" : range.replaceAll("[^a-zA-Z0-9_-]", "");
		String csv = bi.exportCsv(dataset, range, city);
		return ResponseEntity.ok()
				.header(HttpHeaders.CONTENT_DISPOSITION,
						"attachment; filename=\"azantix-bi-" + safeDataset + "-" + safeRange + ".csv\"")
				.header(HttpHeaders.CACHE_CONTROL, "no-store")
				.contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
				.body(csv.getBytes(StandardCharsets.UTF_8));
	}

	@GetMapping("/embed")
	@PreAuthorize("hasRole('ADMIN')")
	public Map<String, Object> getEmbed() {
		return bi.getEmbedConfig();
	}

	@PutMapping("/embed")
	@PreAuthorize("hasRole('SUPER_ADMIN')")
	public Map<String, Object> updateEmbed(@RequestBody(required = false) Map<String, Object> body) {
		Object url = body == null ? null : body.get("embedUrl");
		return bi.updateEmbedConfig(url == null ? null : String.valueOf(url));
	}
}
