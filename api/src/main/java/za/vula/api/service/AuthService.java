package za.vula.api.service;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.campus.GeoNotice;
import za.vula.api.common.ApiException;
import za.vula.api.common.Util;
import za.vula.api.domain.OtpRecord;
import za.vula.api.domain.User;
import za.vula.api.repo.OtpRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.JwtService;
import za.vula.api.security.OtpDelivery;
import za.vula.api.security.OtpPolicy;

@Service
public class AuthService {
	private final UserRepo users;
	private final OtpRepo otps;
	private final PasswordEncoder encoder;
	private final JwtService jwt;
	private final NotifyService notify;
	private final GrowthService growth;
	private final za.vula.api.config.VulaProperties props;

	public AuthService(UserRepo users, OtpRepo otps, PasswordEncoder encoder, JwtService jwt,
			NotifyService notify, GrowthService growth, za.vula.api.config.VulaProperties props) {
		this.props = props;
		this.users = users;
		this.otps = otps;
		this.encoder = encoder;
		this.jwt = jwt;
		this.notify = notify;
		this.growth = growth;
	}

	@Transactional
	public Map<String, Object> requestOtp(String rawPhone) {
		String phone = Util.normalizePhone(rawPhone);
		OffsetDateTime now = OffsetDateTime.now();
		OtpPolicy.assertCanRequest(
				otps.countByPhoneAndCreatedAtAfter(phone, now.minus(OtpPolicy.REQUEST_GAP)),
				otps.countByPhoneAndCreatedAtAfter(phone, now.minus(OtpPolicy.REQUEST_WINDOW)));
		otps.findTopByPhoneOrderByCreatedAtDesc(phone).ifPresent(latest ->
				OtpPolicy.assertNotLocked(latest.getAttempts(), latest.getCreatedAt(), now));
		OtpRecord rec = new OtpRecord();
		rec.setPhone(phone);
		rec.setExpiresAt(now.plus(OtpPolicy.CODE_TTL));
		OtpDelivery.Mode mode = deliveryMode();
		if (mode == OtpDelivery.Mode.DEMO) {
			// Demo/dev only: fixed code, and Twilio is never called.
			rec.setOtpHash(encoder.encode(OtpPolicy.DEMO_CODE));
			otps.save(rec);
			return OtpPolicy.publicResponse(phone);
		}
		if (mode == OtpDelivery.Mode.VERIFY && notify.deliverOtpViaVerify(phone) != null) {
			// Twilio Verify owns the code; we keep the row for rate limits and attempt counts.
			rec.setOtpHash(OtpDelivery.VERIFY_MARKER);
			otps.save(rec);
			return OtpPolicy.publicResponse(phone);
		}
		// No Verify, or Verify refused both SMS and WhatsApp: our own code over the WhatsApp Messages path.
		String otp = OtpPolicy.newCode();
		rec.setOtpHash(encoder.encode(otp));
		otps.save(rec);
		notify.deliverOtp(phone, otp);
		return OtpPolicy.publicResponse(phone);
	}

	@Transactional
	public Map<String, Object> verify(String rawPhone, String otp, String firstName, String lastName, String email,
			String province, String referralCode) {
		String phone = Util.normalizePhone(rawPhone);
		OtpRecord rec = otps.findTopByPhoneAndUsedFalseOrderByCreatedAtDesc(phone)
				.orElseThrow(() -> ApiException.unauthorized("Request an OTP first"));
		OffsetDateTime now = OffsetDateTime.now();
		OtpPolicy.assertUsable(rec.getExpiresAt(), rec.getAttempts(), now);
		boolean ok = OtpDelivery.VERIFY_MARKER.equals(rec.getOtpHash())
				? notify.checkOtpViaVerify(phone, otp)
				: OtpPolicy.matches(encoder, otp, rec.getOtpHash());
		if (!ok) {
			rec.setAttempts(rec.getAttempts() + 1);
			otps.save(rec);
			throw ApiException.unauthorized("Invalid OTP");
		}
		rec.setUsed(true);
		otps.save(rec);

		User user = users.findByPhone(phone).orElseGet(() -> {
			User u = new User();
			u.setPhone(phone);
			u.setRole("buyer");
			u.setActive(true);
			return u;
		});
		if (firstName != null && !firstName.isBlank()) {
			user.setFirstName(firstName.trim());
		}
		if (lastName != null && !lastName.isBlank()) {
			user.setLastName(lastName.trim());
		}
		if (email != null && !email.isBlank()) {
			user.setEmail(email.trim());
		}
		if (province != null) {
			user.setProvince(province);
		}
		if (!user.isRegistered() && notBlank(user.getFirstName()) && notBlank(user.getLastName())) {
			user.setRegisteredAt(OffsetDateTime.now()); // accounts that already had a full name before registration existed
		}
		user = users.save(user);
		growth.ensureReferralCode(user);
		if (referralCode != null && !referralCode.isBlank()) {
			growth.attachReferrer(user, referralCode);
		}
		if (user.getFirstName() == null || user.getFirstName().isBlank()) {
			notify.whatsapp(user, "welcome", "Welcome to Azantix. Add your name so organisers know who’s at the gate.");
		}
		return tokens(user);
	}

	/** One-time registration after the first SMS code. The full name is then permanently linked to the number. */
	@Transactional
	public Map<String, Object> register(User user, String fullName, String email, String idNumber) {
		if (user.isRegistered()) {
			throw ApiException.conflict("This number is already registered");
		}
		var name = za.vula.api.security.Registration.fullName(fullName);
		String mail = za.vula.api.security.Registration.email(email);
		String id = za.vula.api.security.Registration.idNumber(idNumber);
		user.setFirstName(name.first());
		user.setLastName(name.last());
		if (mail != null) user.setEmail(mail);
		if (id != null) {
			user.setIdNumberEnc(pii().encrypt(id));
			user.setIdNumberHint(za.vula.api.security.PiiCipher.hint(id));
		}
		user.setRegisteredAt(OffsetDateTime.now());
		return tokens(users.save(user));
	}

	@Transactional
	public Map<String, Object> setPasscode(User user, String passcode) {
		if (!user.isRegistered()) throw ApiException.bad("Finish registering first");
		user.setPasscodeHash(encoder.encode(za.vula.api.security.PasscodePolicy.validate(passcode)));
		user.setPasscodeFailures(0);
		user.setPasscodeLockedUntil(null);
		return userView(users.save(user));
	}

	/** Phone + 6-digit passcode. 5 wrong tries locks the passcode for 30 minutes (SMS code still works). */
	@Transactional(noRollbackFor = ApiException.class)
	public Map<String, Object> passcodeLogin(String rawPhone, String passcode) {
		String phone = Util.normalizePhone(rawPhone);
		OffsetDateTime now = OffsetDateTime.now();
		User user = users.findByPhone(phone).orElse(null);
		if (user == null || user.getPasscodeHash() == null || !user.isActive()) {
			encoder.matches(String.valueOf(passcode), dummyHash()); // same cost whether or not the number exists
			throw ApiException.unauthorized("Wrong number or passcode. Use the SMS code instead.");
		}
		if (za.vula.api.security.PasscodePolicy.locked(user.getPasscodeLockedUntil(), now)) {
			throw ApiException.tooMany("Too many wrong passcodes. Wait 30 minutes or sign in with the SMS code.");
		}
		if (passcode == null || !encoder.matches(passcode, user.getPasscodeHash())) {
			int f = user.getPasscodeFailures() + 1;
			user.setPasscodeFailures(f);
			var lock = za.vula.api.security.PasscodePolicy.lockAfter(f, now);
			if (lock != null) {
				user.setPasscodeLockedUntil(lock);
				user.setPasscodeFailures(0);
			}
			users.save(user);
			throw ApiException.unauthorized("Wrong number or passcode. Use the SMS code instead.");
		}
		user.setPasscodeFailures(0);
		user.setPasscodeLockedUntil(null);
		return tokens(users.save(user));
	}

	/** Swap a refresh token (kept behind biometrics on the phone) for fresh tokens. */
	public Map<String, Object> refresh(String refreshToken) {
		try {
			var claims = jwt.parse(refreshToken);
			if (!"refresh".equals(claims.get("typ"))) throw ApiException.unauthorized("Sign in again");
			User u = require(java.util.UUID.fromString(claims.getSubject()));
			if (!u.isActive()) throw ApiException.forbidden("Account disabled");
			return tokens(u);
		} catch (ApiException e) {
			throw e;
		} catch (Exception e) {
			throw ApiException.unauthorized("Sign in again");
		}
	}

	/** Switch the active role. Only granted roles; the server is the only place this is decided. */
	@Transactional
	public Map<String, Object> switchRole(User user, String role) {
		user.setRole(role);
		return tokens(users.save(user));
	}

	private static boolean notBlank(String s) {
		return s != null && !s.isBlank();
	}

	private volatile String dummyHash;

	private String dummyHash() {
		if (dummyHash == null) dummyHash = encoder.encode("no-passcode-set");
		return dummyHash;
	}

	private za.vula.api.security.PiiCipher pii() {
		String key = System.getenv("VULA_PII_KEY");
		return new za.vula.api.security.PiiCipher(key != null && !key.isBlank() ? key : props.jwt().secret());
	}

	public Map<String, Object> tokens(User user) {
		growth.ensureReferralCode(user);
		String access = jwt.accessToken(user.getId(), user.getRole(), user.getPhone(), Map.of());
		String refresh = jwt.refreshToken(user.getId());
		return Map.of(
				"accessToken", access,
				"refreshToken", refresh,
				"needsRegistration", !user.isRegistered(),
				"user", userView(user));
	}

	public Map<String, Object> userView(User user) {
		growth.ensureReferralCode(user);
		Map<String, Object> m = new HashMap<>();
		m.put("id", user.getId());
		m.put("phone", user.getPhone());
		m.put("firstName", user.getFirstName());
		m.put("lastName", user.getLastName());
		m.put("email", user.getEmail());
		m.put("province", user.getProvince());
		m.put("role", user.getRole());
		m.put("roles", user.grantedRoles());
		m.put("registered", user.isRegistered());
		m.put("hasPasscode", user.getPasscodeHash() != null);
		m.put("idNumberHint", user.getIdNumberHint());
		m.put("name", user.displayName());
		m.put("referralCode", user.getReferralCode());
		m.put("referralCredit", user.getReferralCredit() == null ? java.math.BigDecimal.ZERO : user.getReferralCredit());
		m.put("campus", user.getCampus());
		m.put("campusEmail", user.getCampusEmail());
		m.put("campusVerified", user.isCampusVerified());
		m.put("country", user.getCountry() == null ? "ZA" : user.getCountry());
		m.put("city", user.getCity() == null ? "" : user.getCity());
		m.put("affiliations", user.getAffiliations() == null ? "" : user.getAffiliations());
		m.put("whatsappOptIn", user.isWhatsappOptIn());
		m.put("cityNotices", user.isCityNotices());
		return m;
	}

	@Transactional
	public void addWalletCredit(java.util.UUID userId, java.math.BigDecimal amount) {
		User u = require(userId);
		u.setReferralCredit((u.getReferralCredit() == null ? java.math.BigDecimal.ZERO : u.getReferralCredit()).add(amount));
		users.save(u);
	}

	@Transactional
	public Map<String, Object> updateProfile(User user, String firstName, String lastName, String email, String province) {
		return updateProfile(user, firstName, lastName, email, province, null, null, null, null);
	}

	@Transactional
	public Map<String, Object> updateProfile(User user, String firstName, String lastName, String email, String province,
			String city, String affiliations, Boolean whatsappOptIn, Boolean cityNotices) {
		if (user.isRegistered()) {
			boolean changed = (firstName != null && !firstName.trim().equals(user.getFirstName()))
					|| (lastName != null && !lastName.trim().equals(user.getLastName()));
			if (changed) throw ApiException.bad("Your name is linked to your number. Contact support to change it.");
		} else {
			if (firstName != null) user.setFirstName(firstName.trim());
			if (lastName != null) user.setLastName(lastName.trim());
		}
		if (email != null) user.setEmail(email.trim());
		if (province != null) user.setProvince(province);
		if (city != null) user.setCity(GeoNotice.savedPlace(city, null, null));
		if (affiliations != null) user.setAffiliations(za.vula.api.campus.ActivityMatch.normalize(affiliations));
		if (whatsappOptIn != null) user.setWhatsappOptIn(whatsappOptIn);
		if (cityNotices != null) user.setCityNotices(cityNotices);
		return userView(users.save(user));
	}

	public java.util.Optional<User> find(java.util.UUID id) {
		return id == null ? java.util.Optional.empty() : users.findById(id);
	}

	/** Batch load for list views; missing ids are simply absent (callers fall back to require). */
	public java.util.List<User> findAllById(java.util.Collection<java.util.UUID> ids) {
		return ids.isEmpty() ? java.util.List.of() : users.findAllById(ids);
	}

	public User require(java.util.UUID id) {
		return users.findById(id).orElseThrow(() -> ApiException.unauthorized("Account not found"));
	}

	private OtpDelivery.Mode deliveryMode() {
		var tw = props.twilio();
		return OtpDelivery.mode(props.env(), props.demo(), tw != null && tw.live(), tw == null ? null : tw.verifySid());
	}
}
