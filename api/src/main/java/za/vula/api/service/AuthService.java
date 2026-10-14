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
		String otp = OtpPolicy.newCode(props.env(), props.demo());
		OtpRecord rec = new OtpRecord();
		rec.setPhone(phone);
		rec.setOtpHash(encoder.encode(otp));
		rec.setExpiresAt(now.plus(OtpPolicy.CODE_TTL));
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
		if (!OtpPolicy.matches(encoder, otp, rec.getOtpHash())) {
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

	public Map<String, Object> tokens(User user) {
		growth.ensureReferralCode(user);
		String access = jwt.accessToken(user.getId(), user.getRole(), user.getPhone(), Map.of());
		String refresh = jwt.refreshToken(user.getId());
		return Map.of(
				"accessToken", access,
				"refreshToken", refresh,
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
		if (firstName != null) user.setFirstName(firstName.trim());
		if (lastName != null) user.setLastName(lastName.trim());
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

	public User require(java.util.UUID id) {
		return users.findById(id).orElseThrow(() -> ApiException.unauthorized("Account not found"));
	}
}
