package za.vula.api.wallet;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import za.vula.api.config.VulaProperties;

@Service
public class WalletSigner {
	private static final Logger log = LoggerFactory.getLogger(WalletSigner.class);
	private final VulaProperties props;
	private final ObjectMapper mapper = new ObjectMapper();
	private final RestClient http = RestClient.create();

	public WalletSigner(VulaProperties props) {
		this.props = props;
	}

	public Map<String, Object> sign(Map<String, Object> pass) {
		String base = props.wallet() == null ? "" : props.wallet().serviceUrl();
		if (base == null || base.isBlank()) {
			return Map.of("signed", false);
		}
		try {
			String json = http.post()
					.uri(trim(base) + "/sign")
					.contentType(MediaType.APPLICATION_JSON)
					.body(pass)
					.retrieve()
					.body(String.class);
			JsonNode n = mapper.readTree(json);
			return asMap(n);
		} catch (Exception e) {
			log.info("Wallet signer unavailable ({}). Demo JSON pass only.", e.getMessage());
			return Map.of("signed", false, "reason", e.getMessage());
		}
	}

	@SuppressWarnings("unchecked")
	private Map<String, Object> asMap(JsonNode n) {
		return mapper.convertValue(n, Map.class);
	}

	private static String trim(String url) {
		return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
	}
}
