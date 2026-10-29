package za.vula.api.assistant;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * Any chat-completions LLM. LLM_API_KEY switches it on; LLM_BASE_URL (default OpenAI-compatible
 * https://api.openai.com/v1) and LLM_MODEL pick the provider. Without a key, or if a call fails, the assistant uses its
 * deterministic rules, so organisers always get an answer.
 */
public interface LlmProvider {
	/** Returns the reply, or null if the model couldn't answer. */
	String complete(String system, String user);

	String name();

	static LlmProvider fromEnv() {
		String key = System.getenv("LLM_API_KEY");
		if (key == null || key.isBlank()) {
			return new None();
		}
		String base = System.getenv().getOrDefault("LLM_BASE_URL", "https://api.openai.com/v1");
		String model = System.getenv().getOrDefault("LLM_MODEL", "gpt-4o-mini");
		return new ChatCompletions(base, key, model);
	}

	final class None implements LlmProvider {
		@Override
		public String complete(String system, String user) {
			return null;
		}

		@Override
		public String name() {
			return "rules";
		}
	}

	final class ChatCompletions implements LlmProvider {
		private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
		private static final ObjectMapper JSON = new ObjectMapper();
		private final String base;
		private final String key;
		private final String model;

		ChatCompletions(String base, String key, String model) {
			this.base = base.replaceAll("/+$", "");
			this.key = key;
			this.model = model;
		}

		@Override
		public String complete(String system, String user) {
			try {
				String body = JSON.writeValueAsString(Map.of("model", model, "temperature", 0.6, "max_tokens", 500,
						"messages", List.of(Map.of("role", "system", "content", system), Map.of("role", "user", "content", user))));
				HttpResponse<String> r = HTTP.send(HttpRequest.newBuilder(URI.create(base + "/chat/completions")).timeout(Duration.ofSeconds(25))
						.header("Authorization", "Bearer " + key).header("Content-Type", "application/json")
						.POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
				if (r.statusCode() >= 300) {
					return null;
				}
				String text = JSON.readTree(r.body()).path("choices").path(0).path("message").path("content").asText("");
				return text.isBlank() ? null : text.trim();
			} catch (Exception e) {
				return null;
			}
		}

		@Override
		public String name() {
			return "llm:" + model;
		}
	}
}
