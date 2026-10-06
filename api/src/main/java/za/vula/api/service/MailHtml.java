package za.vula.api.service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/** HTML mail shell. The plain sentence stays the source of the message. */
final class MailHtml {
	private MailHtml() {
	}

	static String html(String template, String plain) {
		String path = "/mail/" + (template == null || template.isBlank() ? "message" : template) + ".html";
		if (MailHtml.class.getResource(path) == null) {
			path = "/mail/message.html";
		}
		String markup = new String(read(path), StandardCharsets.UTF_8);
		return markup.replace("{{body}}", escape(plain == null ? "" : plain).replace("\n", "<br>"));
	}

	static byte[] wordmark() {
		return read("/mail/wordmark.png");
	}

	private static byte[] read(String path) {
		try (var in = MailHtml.class.getResourceAsStream(path)) {
			if (in == null) {
				throw new IllegalStateException("Missing " + path);
			}
			return in.readAllBytes();
		} catch (IOException e) {
			throw new IllegalStateException(e);
		}
	}

	private static String escape(String value) {
		return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
	}
}
