package za.vula.api.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.mail.Session;
import jakarta.mail.Transport;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import java.util.Properties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import za.vula.api.common.Util;
import za.vula.api.common.WebOrigin;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.NotificationLog;
import za.vula.api.domain.User;
import za.vula.api.repo.NotificationRepo;
import za.vula.api.campus.CampusMail;
import za.vula.api.campus.WhatsAppPolicy;
import za.vula.api.security.OtpPolicy;

@Service
public class NotifyService {
	private static final Logger log = LoggerFactory.getLogger(NotifyService.class);
	private final NotificationRepo repo;
	private final VulaProperties props;
	private final ObjectMapper mapper = new ObjectMapper();
	private final RestClient http = RestClient.create();

	public NotifyService(NotificationRepo repo, VulaProperties props) {
		this.repo = repo;
		this.props = props;
	}

	public NotificationLog send(User user, String channel, String template, String body) {
		return send(user, channel, template, body, Map.of());
	}

	public NotificationLog whatsapp(User user, String template, String body) {
		return send(user, "whatsapp", template, body, Map.of());
	}

	public NotificationLog whatsapp(User user, String template, String body, Map<String, String> vars) {
		return send(user, "whatsapp", template, body, vars);
	}

	/** The single gate for WhatsApp. False means in-app (or nothing, if there is no user). */
	public static boolean deliverOnWhatsApp(User user) {
		return WhatsAppPolicy.outbound(user != null && user.isWhatsappOptIn());
	}

	public NotificationLog email(User user, String template, String body) {
		return send(user, "email", template, body, Map.of());
	}

	/** In-app city notice. The stored body is the event text, not a phone number or a location trail. */
	public NotificationLog inApp(User user, String template, String body) {
		NotificationLog logRow = new NotificationLog();
		logRow.setUserId(user == null ? null : user.getId());
		logRow.setChannel("inapp");
		logRow.setTemplate(template);
		logRow.setRecipient("in-app");
		logRow.setBody(body);
		logRow.setStatus("logged");
		return repo.save(logRow);
	}

	/**
	 * Asks Twilio Verify to send a code: SMS first, WhatsApp if SMS is refused.
	 * Returns the channel that worked, or null. The code never passes through us.
	 */
	public String deliverOtpViaVerify(String phone) {
		String channel = OtpPolicy.verifyChannel(za.vula.api.security.OtpDelivery.sendInOrder(c -> {
			verifyPost("Verifications", phone, Map.of("Channel", c));
			return true;
		}));
		NotificationLog logRow = new NotificationLog();
		logRow.setChannel(channel == null ? "sms" : channel);
		logRow.setTemplate("otp_verify");
		logRow.setRecipient(phone);
		logRow.setBody(channel == null ? "Twilio Verify could not send the code." : OtpPolicy.deliveryNotice());
		logRow.setStatus(channel == null ? "failed" : "sent");
		repo.save(logRow);
		if (channel == null) {
			log.warn("OTP delivery via Twilio Verify failed on all channels");
		}
		return channel;
	}

	/** Checks a code with Twilio Verify. True only when Twilio says it is approved. */
	@SuppressWarnings("unchecked")
	public boolean checkOtpViaVerify(String phone, String code) {
		if (code == null || code.isBlank()) {
			return false;
		}
		try {
			String json = verifyPost("VerificationCheck", phone, Map.of("Code", code.trim()));
			Map<String, Object> res = mapper.readValue(json, Map.class);
			return "approved".equals(res.get("status"));
		} catch (Exception e) {
			// 404 means expired, used or too many attempts: treat as a wrong code.
			return false;
		}
	}

	private String verifyPost(String path, String phone, Map<String, String> extra) {
		var tw = props.twilio();
		LinkedMultiValueMap<String, String> form = new LinkedMultiValueMap<>();
		form.add("To", Util.e164(phone));
		extra.forEach(form::add);
		String auth = Base64.getEncoder().encodeToString(
				(tw.accountSid() + ":" + tw.authToken()).getBytes(StandardCharsets.UTF_8));
		return http.post()
				.uri("https://verify.twilio.com/v2/Services/" + tw.verifySid() + "/" + path)
				.header("Authorization", "Basic " + auth)
				.contentType(MediaType.APPLICATION_FORM_URLENCODED)
				.body(form)
				.retrieve()
				.body(String.class);
	}

	/**
	 * Sends the code to the carrier when Twilio is configured.
	 * The stored notice and any log line never include the code.
	 */
	public void deliverOtp(String phone, String code) {
		String status = "withheld";
		if (props.twilio() != null && props.twilio().live()) {
			try {
				twilioText(phone, "Azantix code " + code + ". It expires in 5 minutes. Do not share it.");
				status = "sent";
			} catch (Exception e) {
				log.warn("OTP delivery failed");
				status = "failed";
			}
		}
		String notice = "sent".equals(status)
				? OtpPolicy.deliveryNotice()
				: "Azantix sign-in code was not stored.";
		OtpPolicy.assertNotLogged(notice, code);
		NotificationLog logRow = new NotificationLog();
		logRow.setChannel("sms");
		logRow.setTemplate("otp");
		logRow.setRecipient(phone);
		logRow.setBody(notice);
		logRow.setStatus(status);
		repo.save(logRow);
	}

	/** Plain SMS sender for basic phones (TWILIO_SMS_FROM). Empty means SMS is not live and tickets are only logged. */
	@org.springframework.beans.factory.annotation.Value("${TWILIO_SMS_FROM:}")
	private String smsFrom = "";

	public boolean ticketSmsLive() {
		return smsFrom != null && !smsFrom.isBlank() && props.twilio() != null && props.twilio().live();
	}

	/**
	 * Sends a ticket SMS to any phone. The stored log keeps only the notice (never the door code).
	 * Without a live SMS sender (demo or before Twilio verification) nothing leaves the server and the row says "logged".
	 */
	public String deliverTicketSms(java.util.UUID userId, String phone, String body, String notice) {
		String status = "logged";
		if (ticketSmsLive()) {
			try {
				var tw = props.twilio();
				LinkedMultiValueMap<String, String> form = new LinkedMultiValueMap<>();
				form.add("From", smsFrom);
				form.add("To", Util.e164(phone));
				form.add("Body", body);
				String auth = Base64.getEncoder().encodeToString(
						(tw.accountSid() + ":" + tw.authToken()).getBytes(StandardCharsets.UTF_8));
				http.post()
						.uri("https://api.twilio.com/2010-04-01/Accounts/" + tw.accountSid() + "/Messages.json")
						.header("Authorization", "Basic " + auth)
						.contentType(MediaType.APPLICATION_FORM_URLENCODED)
						.body(form)
						.retrieve()
						.body(String.class);
				status = "sent";
			} catch (Exception e) {
				log.warn("Ticket SMS delivery failed");
				status = "failed";
			}
		} else {
			log.info("Ticket SMS not live; logged only: {}", notice);
		}
		NotificationLog logRow = new NotificationLog();
		logRow.setUserId(userId);
		logRow.setChannel("sms");
		logRow.setTemplate("ticket_sms");
		logRow.setRecipient(phone);
		logRow.setBody(notice);
		logRow.setStatus(status);
		repo.save(logRow);
		return status;
	}

	/**
	 * Sends a campus code only when mail is configured.
	 * The stored notice never includes the code.
	 */
	public boolean deliverCampusCode(String email, String code) {
		String notice = CampusMail.notice();
		CampusMail.assertNotLogged(notice, code);
		String status = "withheld";
		if (props.mail() != null && props.mail().live()) {
			try {
				smtp(email, "Your Azantix campus code",
						"Your Azantix campus code is " + code + ". It expires in 5 minutes. Do not share it.");
				status = "sent";
			} catch (Exception e) {
				log.warn("Campus mail delivery failed");
				status = "failed";
			}
		}
		NotificationLog logRow = new NotificationLog();
		logRow.setChannel("email");
		logRow.setTemplate("campus_code");
		logRow.setRecipient(email);
		logRow.setBody(notice);
		logRow.setStatus(status);
		repo.save(logRow);
		return "sent".equals(status);
	}

	private void smtp(String to, String subject, String body) throws Exception {
		var mail = props.mail();
		Properties properties = new Properties();
		properties.put("mail.smtp.host", mail.host());
		properties.put("mail.smtp.port", String.valueOf(mail.portOrDefault()));
		boolean auth = mail.username() != null && !mail.username().isBlank();
		properties.put("mail.smtp.auth", Boolean.toString(auth));
		properties.put("mail.smtp.starttls.enable", "true");
		Session session = Session.getInstance(properties, auth ? new jakarta.mail.Authenticator() {
			@Override
			protected jakarta.mail.PasswordAuthentication getPasswordAuthentication() {
				return new jakarta.mail.PasswordAuthentication(mail.username(), mail.password() == null ? "" : mail.password());
			}
		} : null);
		MimeMessage message = new MimeMessage(session);
		String from = mail.from() == null || mail.from().isBlank()
				? "noreply@" + WebOrigin.host(props.publicWeb())
				: mail.from();
		message.setFrom(new InternetAddress(from));
		message.setRecipients(MimeMessage.RecipientType.TO, InternetAddress.parse(to));
		message.setSubject(subject);
		message.setText(body);
		Transport.send(message);
	}

	public NotificationLog send(User user, String channel, String template, String body, Map<String, String> vars) {
		NotificationLog logRow = new NotificationLog();
		logRow.setUserId(user == null ? null : user.getId());
		logRow.setChannel(channel);
		logRow.setTemplate(template);
		logRow.setRecipient(user == null ? "" : user.getPhone());
		logRow.setBody(body);
		if ("whatsapp".equals(channel) && !deliverOnWhatsApp(user)) {
			logRow.setChannel(user == null ? "whatsapp" : "inapp");
			logRow.setRecipient(user == null ? "" : "in-app");
			logRow.setStatus(user == null ? "withheld" : "logged");
			return repo.save(logRow);
		}
		if ("whatsapp".equals(channel) && props.twilio() != null && props.twilio().live() && user != null) {
			try {
				twilioWhatsApp(user, template, body, vars);
				logRow.setStatus("sent");
			} catch (Exception e) {
				log.warn("Twilio failed: {}", e.getMessage());
				logRow.setStatus("failed");
				logRow.setBody(body + "\n\n[twilio: " + e.getMessage() + "]");
			}
		} else {
			logRow.setStatus("logged");
		}
		return repo.save(logRow);
	}

	private void twilioText(String phone, String body) {
		var tw = props.twilio();
		LinkedMultiValueMap<String, String> form = new LinkedMultiValueMap<>();
		form.add("From", tw.whatsappFrom());
		form.add("To", "whatsapp:" + Util.e164(phone));
		form.add("Body", body);
		String auth = Base64.getEncoder().encodeToString(
				(tw.accountSid() + ":" + tw.authToken()).getBytes(StandardCharsets.UTF_8));
		http.post()
				.uri("https://api.twilio.com/2010-04-01/Accounts/" + tw.accountSid() + "/Messages.json")
				.header("Authorization", "Basic " + auth)
				.contentType(MediaType.APPLICATION_FORM_URLENCODED)
				.body(form)
				.retrieve()
				.body(String.class);
	}

	private void twilioWhatsApp(User user, String template, String body, Map<String, String> vars) {
		var tw = props.twilio();
		String to = "whatsapp:" + Util.e164(user.getPhone());
		String sid = templateSid(template);
		LinkedMultiValueMap<String, String> form = new LinkedMultiValueMap<>();
		form.add("From", tw.whatsappFrom());
		form.add("To", to);
		if (sid != null && !sid.isBlank()) {
			form.add("ContentSid", sid);
			Map<String, String> content = vars == null || vars.isEmpty()
					? Map.of("1", user.displayName())
					: vars;
			try {
				form.add("ContentVariables", mapper.writeValueAsString(content));
			} catch (Exception ignored) {
			}
		} else {
			form.add("Body", body);
		}
		String auth = Base64.getEncoder().encodeToString(
				(tw.accountSid() + ":" + tw.authToken()).getBytes(StandardCharsets.UTF_8));
		http.post()
				.uri("https://api.twilio.com/2010-04-01/Accounts/" + tw.accountSid() + "/Messages.json")
				.header("Authorization", "Basic " + auth)
				.contentType(MediaType.APPLICATION_FORM_URLENCODED)
				.body(form)
				.retrieve()
				.body(String.class);
	}

	private String templateSid(String template) {
		if (props.twilio() == null) {
			return "";
		}
		var tw = props.twilio();
		Map<String, String> map = new HashMap<>();
		map.put("ticket_confirmation", tw.bookingTemplate());
		map.put("payment_failed", tw.failedTemplate());
		map.put("waitlist_available", tw.waitlistTemplate());
		map.put("waitlist_joined", tw.waitlistTemplate());
		map.put("refund_done", tw.refundTemplate());
		map.put("stokvel_reminder", tw.stokvelTemplate());
		map.put("group_invite", tw.groupTemplate());
		map.put("resale_bought", tw.bookingTemplate());
		map.put("resale_sold", tw.bookingTemplate());
		return map.getOrDefault(template, "");
	}
}
