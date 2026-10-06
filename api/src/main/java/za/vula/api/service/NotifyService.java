package za.vula.api.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.activation.DataHandler;
import jakarta.mail.Session;
import jakarta.mail.Transport;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeBodyPart;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import jakarta.mail.util.ByteArrayDataSource;
import java.io.InputStream;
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
		message.setContent(branded(body));
		Transport.send(message);
	}

	/** Plain text plus an HTML footer. The logo is not on the app icon; it is on the mail. */
	private MimeMultipart branded(String body) throws Exception {
		String footer = "\n\nAccess, Elevated.\nTickets · Events · Nightlife\n";
		MimeBodyPart text = new MimeBodyPart();
		text.setText(body + footer, "UTF-8");
		MimeBodyPart html = new MimeBodyPart();
		html.setContent(htmlBody(body), "text/html; charset=UTF-8");
		MimeMultipart alternative = new MimeMultipart("alternative");
		alternative.addBodyPart(text);
		alternative.addBodyPart(html);
		MimeBodyPart wrap = new MimeBodyPart();
		wrap.setContent(alternative);
		MimeMultipart related = new MimeMultipart("related");
		related.addBodyPart(wrap);
		byte[] logo = wordmarkPng();
		if (logo.length > 0) {
			MimeBodyPart image = new MimeBodyPart();
			image.setDataHandler(new DataHandler(new ByteArrayDataSource(logo, "image/png")));
			image.setHeader("Content-ID", "<azantix-wordmark>");
			image.setDisposition(MimeBodyPart.INLINE);
			image.setFileName("azantix.png");
			related.addBodyPart(image);
		}
		return related;
	}

	private static String htmlBody(String body) {
		String safe = body.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\n", "<br>");
		return """
				<!DOCTYPE html>
				<html><body style="margin:0;background:#0B0B0B;color:#F7F4EF;font-family:Montserrat,Outfit,Arial,sans-serif;">
				<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0B0B0B;">
				<tr><td align="center" style="padding:32px 16px;">
				<table role="presentation" width="560" style="max-width:560px;">
				<tr><td style="padding-bottom:24px;"><img src="cid:azantix-wordmark" width="280" alt="Azantix"></td></tr>
				<tr><td style="font-size:16px;line-height:1.5;color:#F7F4EF;">%s</td></tr>
				<tr><td style="padding-top:28px;font-size:18px;color:#D4AF37;">Access, Elevated.</td></tr>
				<tr><td style="padding-top:8px;font-size:12px;letter-spacing:0.16em;color:#E8D3A8;">Tickets · Events · Nightlife</td></tr>
				</table></td></tr></table></body></html>
				""".formatted(safe);
	}

	private byte[] wordmarkPng() {
		try (InputStream in = NotifyService.class.getResourceAsStream("/mail/wordmark.png")) {
			return in == null ? new byte[0] : in.readAllBytes();
		} catch (Exception e) {
			return new byte[0];
		}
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
