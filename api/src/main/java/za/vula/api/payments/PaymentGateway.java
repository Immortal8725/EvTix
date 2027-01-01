package za.vula.api.payments;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import za.vula.api.common.ApiException;
import za.vula.api.common.Util;
import za.vula.api.common.WebOrigin;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.Event;
import za.vula.api.domain.Order;
import za.vula.api.domain.Payment;
import za.vula.api.domain.ResaleListing;
import za.vula.api.domain.User;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.PaymentRepo;
import za.vula.api.service.CommerceService;
import za.vula.api.service.GrowthService;

@Service
public class PaymentGateway {
	private static final Logger log = LoggerFactory.getLogger(PaymentGateway.class);
	private final PaymentRepo payments;
	private final OrderRepo orders;
	private final EventRepo events;
	private final CommerceService commerce;
	private final GrowthService growth;
	private final VulaProperties props;
	private final ObjectMapper mapper = new ObjectMapper();
	private final RestClient http = RestClient.create();

	public PaymentGateway(PaymentRepo payments, OrderRepo orders, EventRepo events, @Lazy CommerceService commerce,
			@Lazy GrowthService growth, VulaProperties props) {
		this.payments = payments;
		this.orders = orders;
		this.events = events;
		this.commerce = commerce;
		this.growth = growth;
		this.props = props;
	}

	@Transactional
	public Map<String, Object> initiate(User user, Order order, String method) {
		Event event = events.findById(order.getEventId()).orElseThrow(() -> ApiException.notFound("Event not found"));
		String currency = order.getCurrency() == null ? event.getCurrency() : order.getCurrency();
		PaymentRail rail = PaymentRail.of(method, currency);
		if (!isLive(rail)) {
			return PaymentCheckout.unconfigured(order.getId(), rail);
		}
		Map<String, Object> extra = new HashMap<>();
		String checkoutUrl;
		String providerRef;
		try {
			if (rail == PaymentRail.CYBERFORGE) {
			try {
				Map<String, String> cf = cyberforgeCheckout(user, order);
				providerRef = cf.get("providerRef");
				checkoutUrl = cf.get("checkoutUrl");
			} catch (CyberforgePay.Unavailable | CyberforgePay.Refused e) {
				log.warn("Cyberforge Pay did not start checkout");
				if (!CyberforgePay.fromEnv().fallback()) {
					throw ApiException.bad("Online payment is temporarily unavailable. Your order is still held, so please try again in a few minutes.");
				}
				rail = PaymentRail.PEACH;
				if (SimulatedPay.active(props)) {
					providerRef = SimulatedPay.newRef();
					checkoutUrl = org.springframework.web.servlet.support.ServletUriComponentsBuilder.fromCurrentContextPath()
							.path("/api/v1/test-pay/" + providerRef).toUriString();
					extra.put("simulated", true);
				} else if (props.payments() != null && props.payments().peachLive()) {
					Map<String, String> peach = peachCheckout(order, method);
					providerRef = peach.get("id");
					checkoutUrl = peach.get("checkoutUrl");
				} else {
					throw ApiException.bad("Online payment is temporarily unavailable. Your order is still held, so please try again in a few minutes.");
				}
				extra.put("fallbackFrom", "cyberforge");
			}
		} else if (rail == PaymentRail.PEACH && SimulatedPay.active(props)) {
				providerRef = SimulatedPay.newRef();
				checkoutUrl = org.springframework.web.servlet.support.ServletUriComponentsBuilder.fromCurrentContextPath()
						.path("/api/v1/test-pay/" + providerRef).toUriString();
				extra.put("simulated", true);
			} else if (rail == PaymentRail.PEACH) {
				Map<String, String> peach = peachCheckout(order, method);
				providerRef = peach.get("id");
				checkoutUrl = peach.get("checkoutUrl");
			} else if (rail == PaymentRail.OZOW) {
				providerRef = "OZ" + order.getId().toString().replace("-", "").substring(0, 18).toUpperCase();
				String web = props.publicWeb() == null ? "" : props.publicWeb().replaceAll("/+$", "");
				String api = org.springframework.web.servlet.support.ServletUriComponentsBuilder.fromCurrentContextPath().toUriString();
				checkoutUrl = OzowPay.checkoutUrl(OzowPay.request(OzowPay.fromEnv(), providerRef, "AZANTIX " + order.getId().toString().substring(0, 8),
						order.getTotal(), web + "/pay/" + order.getId() + "?cancelled=1", web + "/pay/" + order.getId() + "?failed=1",
						web + "/orders/" + order.getId(), api + "/api/v1/webhooks/ozow"));
			} else if (rail == PaymentRail.SNAPSCAN) {
				providerRef = "SS" + order.getId().toString().replace("-", "").substring(0, 18).toUpperCase();
				String web = props.publicWeb() == null ? "" : props.publicWeb().replaceAll("/+$", "");
				checkoutUrl = SnapScanPay.paymentUrl(SnapScanPay.fromEnv(), providerRef, order.getTotal(), web + "/orders/" + order.getId(),
						web + "/pay/" + order.getId() + "?failed=1");
			} else if (rail == PaymentRail.CAPITEC) {
				CapitecPayDirect.Client c = CapitecPayDirect.client().orElseThrow(() -> ApiException.bad("Capitec Pay is not connected"));
				providerRef = c.start(order.getId().toString(), order.getTotal(), user == null ? null : user.getPhone());
				checkoutUrl = "/pay/" + order.getId() + "?method=capitec&pending=1";
				extra.put("approveInApp", true);
			} else if (rail == PaymentRail.PAYFAST) {
				PayFastPay.Config pf = PayFastPay.fromEnv();
				providerRef = "PF" + order.getId().toString().replace("-", "").substring(0, 18).toUpperCase();
				String web = props.publicWeb() == null ? "" : props.publicWeb().replaceAll("/+$", "");
				String api = org.springframework.web.servlet.support.ServletUriComponentsBuilder.fromCurrentContextPath().toUriString();
				checkoutUrl = PayFastPay.checkoutUrl(pf, PayFastPay.checkout(pf, providerRef, order.getTotal(),
						"AZANTIX " + order.getId().toString().substring(0, 8), web + "/orders/" + order.getId(),
						web + "/pay/" + order.getId() + "?cancelled=1", api + "/api/v1/webhooks/payfast",
						user == null ? null : user.getEmail(), null));
				extra.put("sandbox", pf.sandbox());
			} else if (rail == PaymentRail.CASH) {
				AltPay.CashVoucher v = AltPay.cash(false).create(order.getId(), order.getTotal(), user == null ? null : user.getPhone());
				providerRef = v.reference();
				checkoutUrl = "/pay/" + order.getId() + "?method=cash&pending=1";
				extra.put("cashVoucher", Map.of("reference", v.reference(), "barcode", v.barcode(), "expiresAt", v.expiresAt().toString(),
						"instructions", v.instructions()));
			} else if (rail == PaymentRail.BNPL) {
				if (!AltPay.bnplAllowed(order.getTotal())) {
					throw ApiException.bad("Pay later is for orders of R300 or more");
				}
				String web = props.publicWeb() == null ? "" : props.publicWeb().replaceAll("/+$", "");
				AltPay.BnplCheckout b = AltPay.bnpl(false).start(order.getId(), order.getTotal(), web + "/orders/" + order.getId(),
						web + "/pay/" + order.getId() + "?cancelled=1");
				providerRef = b.reference();
				checkoutUrl = b.redirectUrl();
				extra.put("instalments", b.instalments());
			} else if (rail == PaymentRail.PAYSTACK) {
				Map<String, String> ps = paystackInit(user, order);
				providerRef = ps.get("reference");
				checkoutUrl = ps.get("authorizationUrl");
			} else {
				Map<String, String> stk = mpesaStk(user, order);
				providerRef = stk.get("checkoutRequestId");
				extra.put("stkPush", true);
				extra.put("customerMessage", stk.get("customerMessage"));
				checkoutUrl = "/pay/" + order.getId() + "?method=mpesa&pending=1";
			}
		} catch (ApiException e) {
			throw e;
		} catch (Exception e) {
			log.warn("{} checkout did not start", rail);
			throw ApiException.bad("Payment provider did not start checkout");
		}
		Payment p = new Payment();
		p.setOrderId(order.getId());
		p.setProvider(rail.name().toLowerCase());
		p.setAmount(order.getTotal());
		p.setCurrency(currency == null ? "ZAR" : currency);
		p.setStatus("pending");
		p.setProviderRef(providerRef);
		payments.save(p);
		Map<String, Object> out = new HashMap<>();
		out.put("orderId", order.getId());
		out.put("provider", p.getProvider());
		out.put("rail", rail.name().toLowerCase());
		out.put("amount", order.getTotal());
		out.put("currency", p.getCurrency());
		out.put("checkoutUrl", checkoutUrl);
		out.put("status", "unpaid");
		out.put("orderStatus", order.getStatus());
		out.put("live", true);
		out.put("configured", true);
		out.put("paid", false);
		out.put("providerRef", providerRef);
		out.putAll(extra);
		return out;
	}

	@Transactional
	public Map<String, Object> startResale(User buyer, UUID listingId) {
		ResaleListing listing = growth.requireListed(listingId, buyer);
		if (listing.getSellerId().equals(buyer.getId())) {
			throw ApiException.bad("You cannot buy your own listing");
		}
		Event event = events.findById(listing.getEventId()).orElseThrow(() -> ApiException.notFound("Event not found"));
		String method = PaymentRails.forCountry(event.getCountry()).get(0);
		PaymentRail rail = PaymentRail.of(method, event.getCurrency());
		if (!isLive(rail)) {
			Map<String, Object> out = new HashMap<>(PaymentCheckout.unconfigured(listingId, rail));
			out.put("listingId", listingId);
			out.put("reissued", false);
			out.put("paid", false);
			out.put("checkoutUrl", "/pay/resale/" + listingId + "?unconfigured=1");
			return out;
		}
		Order order = growth.reserveResale(buyer, listingId);
		try {
			Map<String, Object> out = new HashMap<>(initiate(buyer, order, method));
			out.put("listingId", listingId);
			out.put("reissued", false);
			out.put("paid", false);
			return out;
		} catch (RuntimeException ex) {
			growth.completeResale(listingId, false);
			throw ex;
		}
	}

	public boolean isLive(PaymentRail rail) {
		var pay = props.payments();
		if (rail == PaymentRail.CYBERFORGE) {
			return CyberforgePay.fromEnv().configured();
		}
		if (rail == PaymentRail.OZOW) {
			return OzowPay.configured();
		}
		if (rail == PaymentRail.SNAPSCAN) {
			return SnapScanPay.configured();
		}
		if (rail == PaymentRail.CAPITEC) {
			return CapitecPayDirect.configured();
		}
		if (rail == PaymentRail.PAYFAST) {
			return PayFastPay.configured();
		}
		if (rail == PaymentRail.CASH) {
			return AltPay.cashConfigured();
		}
		if (rail == PaymentRail.BNPL) {
			return AltPay.bnplConfigured();
		}
		if (pay == null) {
			return rail == PaymentRail.PEACH && SimulatedPay.active(props);
		}
		return switch (rail) {
			case PEACH -> pay.peachLive() || SimulatedPay.active(props);
			case PAYSTACK -> pay.paystackLive();
			case MPESA -> pay.mpesaLive();
			case OZOW -> OzowPay.configured();
			case CASH -> AltPay.cashConfigured();
			case BNPL -> AltPay.bnplConfigured();
			case SNAPSCAN -> SnapScanPay.configured();
			case CAPITEC -> CapitecPayDirect.configured();
			case PAYFAST -> PayFastPay.configured();
			case CYBERFORGE -> CyberforgePay.fromEnv().configured();
		};
	}

	public Map<String, Object> demoComplete(Map<String, Object> body) {
		throw SandboxPay.refused();
	}

	public Map<String, Object> peachWebhook(String raw, String signature) {
		WebhookVerifier.peach(peachSecret(), raw, signature);
		JsonNode n = read(raw);
		String ref = text(n, "id");
		if (ref == null) {
			ref = text(n.path("payload"), "id");
		}
		String merchant = first(n, "merchantTransactionId", "ndc");
		if (merchant == null) {
			merchant = text(n.path("payload"), "merchantTransactionId");
		}
		boolean ok = peachSuccess(n);
		return settle(ref, merchant, null, ok, raw, "peach");
	}

	private String peachSecret() {
		String configured = props.payments() == null ? null : props.payments().peachWebhookSecret();
		if ((configured == null || configured.isBlank()) && SimulatedPay.active(props)) {
			return SimulatedPay.bootSecret();
		}
		return configured;
	}

	/** Simulated payment: find the pending payment for a test-pay page. Empty unless simulation is active. */
	public java.util.Optional<Payment> simulatedPayment(String ref) {
		if (!SimulatedPay.active(props) || ref == null || !ref.startsWith(SimulatedPay.REF_PREFIX)) {
			return java.util.Optional.empty();
		}
		return payments.findByProviderRef(ref);
	}

	/**
	 * The test page's Pay or Decline button. Builds a Peach-style result, signs it with the webhook secret and sends
	 * it through the normal webhook verification and settlement path.
	 */
	public Map<String, Object> simulatedResult(String ref, boolean success) {
		Payment p = simulatedPayment(ref).orElseThrow(() -> ApiException.notFound("Test payment not found"));
		var node = mapper.createObjectNode();
		node.put("id", ref);
		node.put("merchantTransactionId", p.getOrderId().toString());
		node.put("amount", p.getAmount().toPlainString());
		node.put("currency", p.getCurrency());
		node.put("simulated", true);
		node.putObject("result")
				.put("code", success ? "000.100.110" : "800.100.151")
				.put("description", success ? "Test payment approved" : "Test card declined");
		String raw = node.toString();
		return peachWebhook(raw, Util.hmacSha256(peachSecret(), raw));
	}

	public Map<String, Object> paystackWebhook(String raw, String signature) {
		WebhookVerifier.paystack(props.payments().paystackSecret(), raw, signature);
		JsonNode n = read(raw);
		String event = text(n, "event");
		JsonNode data = n.path("data");
		String ref = text(data, "reference");
		String orderId = text(data.path("metadata"), "orderId");
		String listingId = text(data.path("metadata"), "listingId");
		boolean ok = "charge.success".equals(event);
		return settle(ref, orderId, listingId, ok, raw, "paystack");
	}

	/** Cash-at-shop provider callback: {"reference": "...", "status": "paid"|"expired"}, signed with CASH_VOUCHER_WEBHOOK_SECRET. */
	@Transactional
	public Map<String, Object> cashWebhook(String raw, String signature) {
		AltPay.verify(System.getenv("CASH_VOUCHER_WEBHOOK_SECRET"), raw, signature);
		JsonNode n = read(raw);
		return settle(text(n, "reference"), null, null, "paid".equalsIgnoreCase(text(n, "status")), raw, "cash");
	}

	/** BNPL provider callback: {"reference": "...", "status": "approved"|"declined"}, signed with BNPL_WEBHOOK_SECRET. */
	@Transactional
	public Map<String, Object> bnplWebhook(String raw, String signature) {
		AltPay.verify(System.getenv("BNPL_WEBHOOK_SECRET"), raw, signature);
		JsonNode n = read(raw);
		return settle(text(n, "reference"), null, null, "approved".equalsIgnoreCase(text(n, "status")), raw, "bnpl");
	}

	/** Ozow posts form fields; the hash is verified with the private key before anything is marked paid. */
	public Map<String, Object> ozowWebhook(Map<String, String> fields) {
		if (!OzowPay.verifyNotify(OzowPay.fromEnv(), fields)) {
			throw ApiException.forbidden("Bad Ozow signature");
		}
		return settle(fields.get("TransactionReference"), null, null, OzowPay.paid(fields), fields.toString(), "ozow");
	}

	public Map<String, Object> mpesaWebhook(String raw, String callbackSecret) {
		WebhookVerifier.mpesa(props.payments().mpesaCallbackSecret(), callbackSecret);
		JsonNode n = read(raw);
		JsonNode cb = n.path("Body").path("stkCallback");
		if (cb.isMissingNode()) {
			cb = n;
		}
		String ref = text(cb, "CheckoutRequestID");
		int code = cb.path("ResultCode").asInt(-1);
		return settle(ref, null, null, code == 0, raw, "mpesa");
	}

	/**
	 * SnapScan webhook. The HMAC must match, and the payment is then re-read from SnapScan's authenticated API, so a
	 * replayed or forged body can't settle an order on its own.
	 */
	public Map<String, Object> snapscanWebhook(String raw, String authorization) {
		SnapScanPay.Config c = SnapScanPay.fromEnv();
		if (!c.live() || !SnapScanPay.validSignature(c, raw, authorization)) {
			throw ApiException.forbidden("Invalid SnapScan notification");
		}
		JsonNode n = read(SnapScanPay.payload(raw));
		String ref = text(n, "merchantReference");
		Payment p = ref == null ? null : payments.findByProviderRef(ref).orElse(null);
		if (p == null) {
			throw ApiException.notFound("Payment not recognised");
		}
		if ("completed".equals(p.getStatus())) {
			return Map.of("orderId", p.getOrderId(), "status", "paid", "duplicate", true);
		}
		JsonNode confirmed = null;
		try {
			JsonNode list = read(http.get().uri(SnapScanPay.paymentsQuery(ref)).header("Authorization", SnapScanPay.basicAuth(c))
					.retrieve().body(String.class));
			for (JsonNode x : list) {
				if (SnapScanPay.settles(x, ref, p.getAmount())) confirmed = x;
			}
		} catch (Exception e) {
			log.warn("SnapScan payment lookup failed");
			throw ApiException.bad("Could not confirm SnapScan payment");
		}
		if (confirmed != null) {
			return settle(ref, null, null, true, confirmed.toString(), "snapscan");
		}
		if ("error".equals(text(n, "status"))) {
			return settle(ref, null, null, false, n.toString(), "snapscan");
		}
		return Map.of("orderId", p.getOrderId(), "status", "pending");
	}

	/**
	 * PayFast ITN. Signature, merchant id, source IP, amount and PayFast's own validate call must all pass before the
	 * order settles. Anything else is refused and changes nothing.
	 */
	public Map<String, Object> payfastWebhook(String raw, String sourceIp) {
		PayFastPay.Config pf = PayFastPay.fromEnv();
		if (!pf.live()) {
			throw ApiException.bad("PayFast is not configured");
		}
		Map<String, String> itn = PayFastPay.parseForm(raw);
		if (!PayFastPay.validSignature(pf, itn) || !PayFastPay.validMerchant(pf, itn)) {
			log.warn("PayFast ITN refused: signature or merchant");
			throw ApiException.forbidden("Invalid PayFast notification");
		}
		if (!PayFastPay.validSource(sourceIp)) {
			log.warn("PayFast ITN refused: source address not in PayFast ranges");
			throw ApiException.forbidden("Invalid PayFast notification");
		}
		String ref = itn.get("m_payment_id");
		Payment p = ref == null ? null : payments.findByProviderRef(ref).orElse(null);
		if (p == null) {
			throw ApiException.notFound("Payment not recognised");
		}
		if (!PayFastPay.validAmount(p.getAmount(), itn)) {
			log.warn("PayFast ITN refused: amount mismatch");
			throw ApiException.forbidden("Invalid PayFast notification");
		}
		if (!payfastServerValid(pf, itn)) {
			log.warn("PayFast ITN refused: server validate did not answer VALID");
			throw ApiException.forbidden("Invalid PayFast notification");
		}
		if ("completed".equals(p.getStatus())) {
			return Map.of("orderId", p.getOrderId(), "status", "paid", "duplicate", true);
		}
		String status = itn.getOrDefault("payment_status", "");
		if (!PayFastPay.complete(itn) && !"CANCELLED".equalsIgnoreCase(status) && !"FAILED".equalsIgnoreCase(status)) {
			return Map.of("orderId", p.getOrderId(), "status", "pending");
		}
		return settle(ref, null, null, PayFastPay.complete(itn), mapper.valueToTree(itn).toString(), "payfast");
	}

	boolean payfastServerValid(PayFastPay.Config pf, Map<String, String> itn) {
		try {
			String body = http.post().uri(PayFastPay.validateUrl(pf))
					.contentType(MediaType.APPLICATION_FORM_URLENCODED)
					.body(PayFastPay.itnParamString(itn)).retrieve().body(String.class);
			return body != null && body.trim().equals("VALID");
		} catch (Exception e) {
			return false;
		}
	}

	// TODO(checkout-funnel): once PR #168 is merged, record REDIRECTED_TO_PAYSTACK ("Sent to payment") here with provider
	// "cyberforge", and PAID after verifyCyberforge confirms PAID. The funnel tables are not on main yet.

	/** Cyberforge Pay: externalRef and Idempotency-Key are the Azantix order id, so a retry returns the same payment. */
	private Map<String, String> cyberforgeCheckout(User user, Order order) {
		String email = user == null ? null : user.getEmail();
		if (email == null || email.isBlank()) {
			// Cyberforge Pay requires a customer email for the Paystack checkout.
			throw new CyberforgePay.Refused(400);
		}
		String web = props.publicWeb() == null ? "" : props.publicWeb().replaceAll("/+$", "");
		String returnUrl = web.isBlank() ? null : web + "/orders/" + order.getId();
		CyberforgePay.Checkout c = CyberforgePay.initiate(CyberforgePay.fromEnv(), order.getId(), order.getTotal(), email, returnUrl);
		if (c.paymentId() == null) {
			throw new CyberforgePay.Unavailable("Cyberforge Pay did not return a payment id");
		}
		// The Cyberforge Pay payment id is stored as providerRef and used for later lookups.
		return Map.of("providerRef", c.paymentId(), "checkoutUrl", c.url());
	}

	private Payment cyberforgePayment(UUID orderId) {
		return payments.findByOrderId(orderId).stream().filter(x -> "cyberforge".equals(x.getProvider()))
				.reduce((a, b) -> b).orElse(null);
	}

	/**
	 * Checks a Cyberforge Pay payment server-side and marks the order paid only when Cyberforge Pay reports PAID
	 * for this order, in ZAR, for the order total. Safe to call repeatedly.
	 */
	public Map<String, Object> verifyCyberforge(UUID orderId) {
		Order order = orders.findById(orderId).orElseThrow(() -> ApiException.notFound("Order not found"));
		Payment p = cyberforgePayment(orderId);
		if (p == null) {
			return Map.of("orderId", orderId, "provider", "cyberforge", "status", order.getStatus(), "checked", false);
		}
		if ("paid".equals(order.getStatus()) || "claimed".equals(order.getStatus()) || "resold".equals(order.getStatus())) {
			return Map.of("orderId", orderId, "provider", "cyberforge", "status", order.getStatus(), "checked", false);
		}
		CyberforgePay.Status st;
		try {
			st = CyberforgePay.lookup(CyberforgePay.fromEnv(), orderId, p.getProviderRef());
		} catch (CyberforgePay.Unavailable | CyberforgePay.Refused e) {
			return Map.of("orderId", orderId, "provider", "cyberforge", "status", order.getStatus(), "checked", false);
		}
		boolean matches = orderId.toString().equals(st.externalRef()) && "ZAR".equalsIgnoreCase(st.currency())
				&& st.amount() != null && st.amount().compareTo(order.getTotal()) == 0;
		if (st.paid() && matches) {
			p.setStatus("completed");
			payments.save(p);
			commerce.completePayment(orderId, true, null);
			return Map.of("orderId", orderId, "provider", "cyberforge", "status", "paid", "checked", true);
		}
		if ("FAILED".equalsIgnoreCase(st.status()) && orderId.toString().equals(st.externalRef())
				&& ("held".equals(order.getStatus()) || "payment_pending".equals(order.getStatus()))) {
			// Cyberforge Pay reports the payment FAILED after a declined or abandoned charge. The buyer can still pay a
			// retry checkout, and a later success is credited by Cyberforge Pay, so only fail the order once its hold
			// has run out; until then the order stays held and a later PAID is still accepted.
			if (order.getHoldExpiresAt() != null && order.getHoldExpiresAt().isBefore(java.time.OffsetDateTime.now())) {
				return failCyberforge(orderId, "Cyberforge Pay reported the payment as failed");
			}
		}
		return Map.of("orderId", orderId, "provider", "cyberforge", "status", order.getStatus(),
				"cyberforgeStatus", st.status(), "checked", true);
	}

	/** Marks a Cyberforge Pay order failed and releases its hold, unless it is already paid or released. */
	public Map<String, Object> failCyberforge(UUID orderId, String reason) {
		Order order = orders.findById(orderId).orElseThrow(() -> ApiException.notFound("Order not found"));
		Payment p = cyberforgePayment(orderId);
		if (p == null || !("held".equals(order.getStatus()) || "payment_pending".equals(order.getStatus()))) {
			return Map.of("orderId", orderId, "provider", "cyberforge", "status", order.getStatus(), "changed", false);
		}
		p.setStatus("failed");
		p.setFailureReason(reason);
		payments.save(p);
		commerce.completePayment(orderId, false, reason);
		return Map.of("orderId", orderId, "provider", "cyberforge", "status", "failed", "changed", true);
	}

	/**
	 * Handles a signature-checked Cyberforge Pay merchant webhook. The event body is never trusted on its own: a
	 * payment.succeeded event triggers the same server-side lookup and amount, currency and reference checks as polling.
	 */
	public Map<String, Object> handleCyberforgeEvent(String type, com.fasterxml.jackson.databind.JsonNode data) {
		String ref = data.path("externalRef").asText("");
		UUID orderId;
		try {
			orderId = UUID.fromString(ref);
		} catch (IllegalArgumentException e) {
			return Map.of("handled", false, "reason", "externalRef is not an Azantix order id");
		}
		Payment p = cyberforgePayment(orderId);
		if (p == null) {
			return Map.of("handled", false, "reason", "no Cyberforge Pay payment for this order");
		}
		String paymentId = data.path("paymentId").asText("");
		if (p.getProviderRef() != null && !p.getProviderRef().equals(orderId.toString()) && !paymentId.isBlank()
				&& !paymentId.equals(p.getProviderRef())) {
			return Map.of("handled", false, "reason", "payment id does not match the stored payment");
		}
		switch (type) {
			case "payment.succeeded" -> {
				Map<String, Object> r = verifyCyberforge(orderId);
				return Map.of("handled", true, "status", String.valueOf(r.get("status")));
			}
			case "payment.failed" -> {
				// Confirm with Cyberforge Pay before releasing the hold: a later success may already have been credited.
				CyberforgePay.Status st;
				try {
					st = CyberforgePay.lookup(CyberforgePay.fromEnv(), orderId, p.getProviderRef());
				} catch (CyberforgePay.Unavailable | CyberforgePay.Refused e) {
					throw new CyberforgePay.Unavailable("Cyberforge Pay could not confirm the failure");
				}
				if (st.paid()) {
					Map<String, Object> r = verifyCyberforge(orderId);
					return Map.of("handled", true, "status", String.valueOf(r.get("status")));
				}
				if (!"FAILED".equalsIgnoreCase(st.status()) || !orderId.toString().equals(st.externalRef())) {
					return Map.of("handled", false, "reason", "Cyberforge Pay does not report the payment as failed");
				}
				Map<String, Object> r = failCyberforge(orderId, "Cyberforge Pay reported the payment as failed");
				return Map.of("handled", true, "status", String.valueOf(r.get("status")));
			}
			case "refund.succeeded", "refund.failed" -> {
				boolean ok = "refund.succeeded".equals(type);
				for (za.vula.api.domain.Refund r : commerce.refunds().findByOrderId(orderId)) {
					if ("paid".equals(r.getStatus()) || "failed".equals(r.getStatus()) || "rejected".equals(r.getStatus())) {
						continue;
					}
					r.setStatus(ok ? "paid" : "failed");
					if (ok) {
						r.setPaidAt(java.time.OffsetDateTime.now());
					}
					commerce.refunds().save(r);
				}
				if (ok) {
					p.setStatus("refunded");
					payments.save(p);
				}
				return Map.of("handled", true, "status", ok ? "refunded" : "refund_failed");
			}
			default -> {
				return Map.of("handled", false, "reason", "unknown event type");
			}
		}
	}

	/** Safety net behind the webhooks: checks Cyberforge Pay for orders still waiting on it, every 5 minutes by default. */
	@org.springframework.scheduling.annotation.Scheduled(fixedDelayString = "${CYBERFORGE_PAY_POLL_MS:300000}", initialDelay = 60000)
	public void pollCyberforge() {
		if (!CyberforgePay.fromEnv().configured()) {
			return;
		}
		try {
			for (Payment p : payments.findAll()) {
				if (!"cyberforge".equals(p.getProvider()) || !"pending".equals(p.getStatus())) {
					continue;
				}
				verifyCyberforge(p.getOrderId());
			}
		} catch (Exception e) {
			log.warn("Cyberforge Pay status poll skipped");
		}
	}

	/**
	 * Sends a cash refund back through PayFast for a PayFast-paid order. Returns "sent", "not_payfast", or "manual" when
	 * the API refused or the keys are missing, so the team pays it out by hand.
	 */
	public String providerRefund(UUID orderId, BigDecimal amount, String reason) {
		if (amount == null || amount.signum() <= 0) return "none";
		Payment p = payments.findByOrderId(orderId).stream()
				.filter(x -> "payfast".equals(x.getProvider()) && "completed".equals(x.getStatus())).findFirst().orElse(null);
		if (p == null) {
			Payment cf = payments.findByOrderId(orderId).stream()
					.filter(x -> "cyberforge".equals(x.getProvider()) && "completed".equals(x.getStatus())).findFirst().orElse(null);
			if (cf == null) return "not_payfast";
			try {
				CyberforgePay.Config c = CyberforgePay.fromEnv();
				if (!c.configured()) return "manual";
				CyberforgePay.Status st = CyberforgePay.lookup(c, orderId, cf.getProviderRef());
				if (st.id() == null || !orderId.toString().equals(st.externalRef())) return "manual";
				CyberforgePay.Refund refund = CyberforgePay.refund(c, st.id(), amount, reason, "azantix-refund-" + orderId);
				return "FAILED".equalsIgnoreCase(refund.status()) ? "manual" : "sent";
			} catch (Exception e) {
				log.warn("Cyberforge Pay refund was not accepted; pay out by hand");
				return "manual";
			}
		}
		PayFastPay.Config pf = PayFastPay.fromEnv();
		String pfId = null;
		try {
			pfId = text(read(p.getWebhookPayload()), "pf_payment_id");
		} catch (Exception ignored) {
		}
		if (!pf.live() || pfId == null) return "manual";
		try {
			String ts = java.time.OffsetDateTime.now().withNano(0).toString();
			Map<String, String> vars = new HashMap<>();
			vars.put("merchant-id", pf.merchantId());
			vars.put("version", "v1");
			vars.put("timestamp", ts);
			vars.put("amount", String.valueOf(PayFastPay.cents(amount)));
			vars.put("reason", reason == null || reason.isBlank() ? "Refund" : reason);
			http.post().uri(PayFastPay.refundUrl(pf, pfId))
					.header("merchant-id", pf.merchantId()).header("version", "v1").header("timestamp", ts)
					.header("signature", PayFastPay.apiSignature(vars, pf.passphrase()))
					.contentType(MediaType.APPLICATION_JSON)
					.body(Map.of("amount", PayFastPay.cents(amount), "reason", vars.get("reason")))
					.retrieve().toBodilessEntity();
			return "sent";
		} catch (Exception e) {
			log.warn("PayFast refund was not accepted; pay out by hand");
			return "manual";
		}
	}

	private Map<String, Object> settle(String providerRef, String orderId, String listingId, boolean ok, String raw,
			String provider) {
		if (listingId != null && !listingId.isBlank()) {
			return growth.completeResale(UUID.fromString(listingId), ok);
		}
		Payment p = providerRef == null ? null : payments.findByProviderRef(providerRef).orElse(null);
		UUID oid = p != null ? p.getOrderId() : (orderId == null || orderId.isBlank() ? null : UUID.fromString(orderId));
		if (oid == null) {
			throw ApiException.notFound("Payment not recognised");
		}
		if (p != null) {
			p.setWebhookPayload(jsonPayload(mapper, raw));
			p.setStatus(ok ? "completed" : "failed");
			payments.save(p);
		}
		return commerce.completePayment(oid, ok, ok ? null : provider + " declined");
	}

	private Map<String, String> peachCheckout(Order order, String method) {
		var pay = props.payments();
		String body = "entityId=" + url(pay.peachEntityId())
				+ "&amount=" + url(order.getTotal().toPlainString())
				+ "&currency=" + url(order.getCurrency() == null ? "ZAR" : order.getCurrency())
				+ "&paymentType=DB"
				+ "&merchantTransactionId=" + url(order.getId().toString())
				+ "&shopperResultUrl=" + url(WebOrigin.join(props.publicWeb(), "/orders/" + order.getId()))
				+ "&customParameters[paymentMethod]=" + url(method)
				+ "&customParameters[paymentBrand]=" + url(PaymentRails.peachBrand(method));
		String json = http.post()
				.uri(trimSlash(pay.peachBaseUrl()) + "/v1/checkouts")
				.header("Authorization", "Bearer " + pay.peachBearer())
				.contentType(MediaType.APPLICATION_FORM_URLENCODED)
				.body(body)
				.retrieve()
				.body(String.class);
		JsonNode n = read(json);
		String id = text(n, "id");
		if (id == null) {
			throw ApiException.bad("Peach did not return a checkout id");
		}
		String url = "https://card.peachpayments.com/v1/paymentWidgets.js?checkoutId=" + id;
		if (n.hasNonNull("redirect") && n.path("redirect").hasNonNull("url")) {
			url = n.path("redirect").path("url").asText();
		}
		return Map.of("id", id, "checkoutUrl", url);
	}

	private Map<String, String> paystackInit(User user, Order order) {
		var pay = props.payments();
		int kobo = order.getTotal().multiply(new BigDecimal("100")).intValue();
		Map<String, Object> payload = new HashMap<>();
		payload.put("email", user.getEmail() == null || user.getEmail().isBlank() ? user.getPhone() + "@vula.test" : user.getEmail());
		payload.put("amount", kobo);
		payload.put("currency", "NGN");
		payload.put("reference", "VULA-" + order.getId());
		payload.put("callback_url", WebOrigin.join(props.publicWeb(), "/orders/" + order.getId()));
		payload.put("metadata", Map.of("orderId", order.getId().toString()));
		String json = http.post()
				.uri("https://api.paystack.co/transaction/initialize")
				.header("Authorization", "Bearer " + pay.paystackSecret())
				.contentType(MediaType.APPLICATION_JSON)
				.body(payload)
				.retrieve()
				.body(String.class);
		JsonNode data = read(json).path("data");
		return Map.of(
				"reference", text(data, "reference"),
				"authorizationUrl", text(data, "authorization_url"));
	}

	private Map<String, String> mpesaStk(User user, Order order) {
		var pay = props.payments();
		String token = mpesaToken();
		String ts = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMddHHmmss"));
		String password = Base64.getEncoder().encodeToString(
				(pay.mpesaShortcode() + pay.mpesaPasskey() + ts).getBytes(StandardCharsets.UTF_8));
		String msisdn = "254" + Util.normalizePhone(user.getPhone()).substring(1);
		Map<String, Object> payload = new HashMap<>();
		payload.put("BusinessShortCode", pay.mpesaShortcode());
		payload.put("Password", password);
		payload.put("Timestamp", ts);
		payload.put("TransactionType", "CustomerPayBillOnline");
		payload.put("Amount", order.getTotal().intValue());
		payload.put("PartyA", msisdn);
		payload.put("PartyB", pay.mpesaShortcode());
		payload.put("PhoneNumber", msisdn);
		payload.put("CallBackURL", pay.mpesaCallbackUrl());
		payload.put("AccountReference", "VULA" + order.getId().toString().substring(0, 8));
		payload.put("TransactionDesc", "Azantix tickets");
		String json = http.post()
				.uri(trimSlash(pay.mpesaBaseUrl()) + "/mpesa/stkpush/v1/processrequest")
				.header("Authorization", "Bearer " + token)
				.contentType(MediaType.APPLICATION_JSON)
				.body(payload)
				.retrieve()
				.body(String.class);
		JsonNode n = read(json);
		String id = text(n, "CheckoutRequestID");
		if (id == null) {
			throw ApiException.bad("M-Pesa STK did not start");
		}
		return Map.of("checkoutRequestId", id, "customerMessage",
				n.path("CustomerMessage").asText("Enter your M-Pesa PIN on the prompt"));
	}

	private String mpesaToken() {
		var pay = props.payments();
		String basic = Base64.getEncoder().encodeToString(
				(pay.mpesaConsumerKey() + ":" + pay.mpesaConsumerSecret()).getBytes(StandardCharsets.UTF_8));
		String json = http.get()
				.uri(trimSlash(pay.mpesaBaseUrl()) + "/oauth/v1/generate?grant_type=client_credentials")
				.header("Authorization", "Basic " + basic)
				.retrieve()
				.body(String.class);
		return read(json).path("access_token").asText();
	}

	private JsonNode read(String raw) {
		try {
			return mapper.readTree(raw == null ? "{}" : raw);
		} catch (Exception e) {
			throw ApiException.bad("Webhook body is not JSON");
		}
	}

	private static String text(JsonNode n, String field) {
		if (n == null || n.isMissingNode() || !n.hasNonNull(field)) {
			return null;
		}
		return n.get(field).asText();
	}

	private static String first(JsonNode n, String... fields) {
		for (String f : fields) {
			String v = text(n, f);
			if (v != null && !v.isBlank()) {
				return v;
			}
		}
		return null;
	}

	private static boolean peachSuccess(JsonNode n) {
		String code = text(n.path("result"), "code");
		if (code == null) {
			code = text(n.path("payload").path("result"), "code");
		}
		if (code == null) {
			return n.path("success").asBoolean(false);
		}
		return code.startsWith("000.000.") || code.startsWith("000.100.");
	}

	private static String trimSlash(String url) {
		if (url == null) {
			return "";
		}
		return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
	}

	private static String url(String s) {
		return java.net.URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8);
	}

	/** webhook_payload is JSONB: keep valid JSON as-is, wrap anything else (form posts) as a JSON string. */
	static String jsonPayload(ObjectMapper mapper, String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		try {
			mapper.readTree(raw);
			return raw;
		} catch (Exception notJson) {
			return mapper.createObjectNode().put("raw", raw).toString();
		}
	}
}
