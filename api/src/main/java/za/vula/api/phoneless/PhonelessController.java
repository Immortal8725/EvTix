package za.vula.api.phoneless;

import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import za.vula.api.common.ApiException;
import za.vula.api.domain.User;
import za.vula.api.security.AuthUser;
import za.vula.api.service.AuthService;

@RestController
@RequestMapping("/api/v1")
public class PhonelessController {
	private final PhonelessService svc;
	private final AuthService auth;

	public PhonelessController(PhonelessService svc, AuthService auth) {
		this.svc = svc;
		this.auth = auth;
	}

	/** Buyer: send this ticket as an SMS with a door code (works on any phone). */
	@PostMapping("/tickets/{id}/sms")
	public Map<String, Object> sms(@PathVariable UUID id, @RequestBody(required = false) Map<String, Object> body) {
		return svc.sendSms(me(), id, body == null || body.get("phone") == null ? null : body.get("phone").toString());
	}

	/** Buyer: printable PDF with a single-use QR. */
	@GetMapping("/tickets/{id}/pdf")
	public ResponseEntity<byte[]> pdf(@PathVariable UUID id) {
		return pdfResponse(svc.pdfForOwner(me(), id), "azantix-ticket.pdf");
	}

	/** Buyer: name the guest this ticket is for. */
	@PutMapping("/tickets/{id}/guest")
	public Map<String, Object> guest(@PathVariable UUID id, @RequestBody Map<String, Object> body) {
		return svc.nameGuest(me(), id, body);
	}

	/** Organiser: print every valid ticket for the event (box office, guest lists). */
	@GetMapping("/organizer/events/{id}/tickets.pdf")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public ResponseEntity<byte[]> bulk(@PathVariable UUID id) {
		return pdfResponse(svc.pdfForEvent(me(), id), "azantix-tickets.pdf");
	}

	/** Organiser: daily box office cash and card per seller. */
	@GetMapping("/organizer/events/{id}/box-office/reconciliation")
	@PreAuthorize("hasAnyRole('ORGANIZER','ORGANISER','ADMIN')")
	public Map<String, Object> reconciliation(@PathVariable UUID id) {
		return svc.reconciliation(me(), id);
	}

	/** Gate: typed SMS or slip code. */
	@PostMapping("/scan/code")
	@PreAuthorize("hasAnyRole('STAFF','SCANNER','SUPERVISOR','BOX_OFFICE')")
	public Map<String, Object> code(@RequestBody Map<String, Object> body) {
		return svc.redeemCode(AuthUser.current(), String.valueOf(body.get("code")), (String) body.get("gate"));
	}

	/** Gate: find a guest by name, ID last 4 or phone. */
	@PostMapping("/scan/guest-search")
	@PreAuthorize("hasAnyRole('STAFF','SCANNER','SUPERVISOR','BOX_OFFICE')")
	public Map<String, Object> search(@RequestBody Map<String, Object> body) {
		return svc.search(AuthUser.current(), String.valueOf(body.get("query")));
	}

	/** Gate: let a named guest in after checking their ID by eye. */
	@PostMapping("/scan/id-checkin")
	@PreAuthorize("hasAnyRole('STAFF','SCANNER','SUPERVISOR','BOX_OFFICE')")
	public Map<String, Object> idCheckIn(@RequestBody Map<String, Object> body) {
		Object id = body.get("ticketId");
		if (id == null) throw ApiException.bad("Choose the guest");
		return svc.idCheckIn(AuthUser.current(), UUID.fromString(id.toString()), Boolean.TRUE.equals(body.get("idSeen")),
				(String) body.get("gate"));
	}

	/** Gate: scanned ID barcode or typed ID vs the named guest. Answers yes/no only. */
	@PostMapping("/scan/id-match")
	@PreAuthorize("hasAnyRole('STAFF','SCANNER','SUPERVISOR','BOX_OFFICE')")
	public Map<String, Object> idMatch(@RequestBody Map<String, Object> body) {
		Object id = body.get("ticketId");
		if (id == null) throw ApiException.bad("Choose the guest");
		boolean barcode = body.get("barcode") != null;
		return svc.idMatch(AuthUser.current(), UUID.fromString(id.toString()),
				barcode ? body.get("barcode").toString() : String.valueOf(body.get("idNumber")), barcode);
	}

	private ResponseEntity<byte[]> pdfResponse(byte[] pdf, String name) {
		return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
				.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + name + "\"")
				.header(HttpHeaders.CACHE_CONTROL, "no-store")
				.body(pdf);
	}

	private User me() {
		if (AuthUser.current().isStaff()) throw ApiException.forbidden("Sign in with your own account");
		return auth.require(AuthUser.current().id());
	}
}
