package za.vula.api.service;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.common.Util;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.OtpRecord;
import za.vula.api.domain.User;
import za.vula.api.repo.OtpRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.security.JwtService;

@Service
public class AuthService {
	private final UserRepo users;
	private final OtpRepo otps;
	private final PasswordEncoder encoder;
	private final JwtService jwt;
	private final VulaProperties props;
	private final NotifyService notify;
	private final GrowthService growth;

	public AuthService(UserRepo users, OtpRepo otps, PasswordEncoder encoder, JwtService jwt,
			VulaProperties props, NotifyService notify, GrowthService growth) {
		this.users = users;
		this.otps = otps;
		this.encoder = encoder;
		this.jwt = jwt;
		this.props = props;
		this.notify = notify;
		this.growth = growth;
	}

	@Transactional
	public Map<String, Object> requestOtp(String rawPhone) {
		String phone = Util.normalizePhone(rawPhone);
		if (otps.countByPhoneAndCreatedAtAfter(phone, OffsetDateTime.now().minusSeconds(60)) > 0) {
			throw ApiException.tooMany("Wait 60 seconds before requesting another OTP");
		}
		String otp = props.demo() ? "123456" : String.valueOf(100000 + (int) (Math.random() * 900000));
		OtpRecord rec = new OtpRecord();
		rec.setPhone(phone);
		rec.setOtpHash(encoder.encode(otp));
		rec.setExpiresAt(OffsetDateTime.now().plusMinutes(5));
		otps.save(rec);
		Map<String, Object> res = new HashMap<>();
		res.put("message", "OTP sent by SMS");
		res.put("expiresIn", 300);
		res.put("phone", phone);
		if (props.demo()) {
			res.put("demoOtp", otp);
			res.put("hint", "Demo mode: use 123456");
		}
		return res;
	}

	@Transactional
	public Map<String, Object> verify(String rawPhone, String otp, String firstName, String lastName, String email,
			String province, String referralCode) {
		String phone = Util.normalizePhone(rawPhone);
		OtpRecord rec = otps.findTopByPhoneAndUsedFalseOrderByCreatedAtDesc(phone)
				.orElseThrow(() -> ApiException.unauthorized("Request an OTP first"));
		if (rec.getExpiresAt().isBefore(OffsetDateTime.now())) {
			throw ApiException.unauthorized("OTP expired. Request a new one.");
		}
		if (rec.getAttempts() >= 3) {
			throw ApiException.forbidden("Too many attempts. Wait 30 minutes.");
		}
		if (!encoder.matches(otp, rec.getOtpHash()) && !(props.demo() && "123456".equals(otp))) {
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
			notify.whatsapp(user, "welcome", "Welcome to EvTix. Add your name so organisers know who’s at the gate.");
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
		if (firstName != null) user.setFirstName(firstName.trim());
		if (lastName != null) user.setLastName(lastName.trim());
		if (email != null) user.setEmail(email.trim());
		if (province != null) user.setProvince(province);
		return userView(users.save(user));
	}

	public User require(java.util.UUID id) {
		return users.findById(id).orElseThrow(() -> ApiException.unauthorized("Account not found"));
	}
}
