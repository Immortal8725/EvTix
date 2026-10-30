package za.vula.api.whatsapp;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Sends WhatsApp text replies. Live needs WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID; anything else is the mock. */
public interface WhatsAppCloud {
	void send(String toWaId, String text);

	boolean live();

	static boolean configured() {
		return present("WHATSAPP_TOKEN") && present("WHATSAPP_PHONE_NUMBER_ID") && present("WHATSAPP_APP_SECRET") && present("WHATSAPP_VERIFY_TOKEN");
	}

	private static boolean present(String k) {
		String v = System.getenv(k);
		return v != null && !v.isBlank();
	}

	static WhatsAppCloud fromEnv() {
		return configured() ? new Graph(System.getenv("WHATSAPP_TOKEN"), System.getenv("WHATSAPP_PHONE_NUMBER_ID")) : new Mock();
	}

	final class Mock implements WhatsAppCloud {
		public record Sent(String to, String text) {
		}

		private final List<Sent> sent = Collections.synchronizedList(new ArrayList<>());

		@Override
		public void send(String to, String text) {
			sent.add(new Sent(to, text));
		}

		public List<Sent> sent() {
			return List.copyOf(sent);
		}

		@Override
		public boolean live() {
			return false;
		}
	}

	final class Graph implements WhatsAppCloud {
		private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
		private final String token;
		private final String phoneId;

		Graph(String token, String phoneId) {
			this.token = token;
			this.phoneId = phoneId;
		}

		@Override
		public void send(String to, String text) {
			String body = "{\"messaging_product\":\"whatsapp\",\"to\":\"" + to.replaceAll("\\D", "") + "\",\"type\":\"text\",\"text\":{\"preview_url\":true,\"body\":"
					+ json(text) + "}}";
			try {
				HttpResponse<String> r = HTTP.send(HttpRequest.newBuilder(URI.create("https://graph.facebook.com/v21.0/" + phoneId + "/messages"))
						.timeout(Duration.ofSeconds(15)).header("Authorization", "Bearer " + token).header("Content-Type", "application/json")
						.POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
				if (r.statusCode() >= 300) {
					throw new IllegalStateException("WhatsApp send failed: HTTP " + r.statusCode());
				}
			} catch (java.io.IOException | InterruptedException e) {
				throw new IllegalStateException("WhatsApp send failed", e);
			}
		}

		@Override
		public boolean live() {
			return true;
		}

		static String json(String s) {
			return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n").replace("\r", "") + "\"";
		}
	}
}
