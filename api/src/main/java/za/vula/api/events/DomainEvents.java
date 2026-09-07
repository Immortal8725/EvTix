package za.vula.api.events;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.Properties;
import java.util.UUID;
import org.apache.kafka.clients.producer.KafkaProducer;
import org.apache.kafka.clients.producer.Producer;
import org.apache.kafka.clients.producer.ProducerConfig;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.common.serialization.StringSerializer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import za.vula.api.config.VulaProperties;

@Service
public class DomainEvents {
	public static final String TICKET_PURCHASED = "ticket.purchased";
	public static final String GATE_SCANNED = "gate.scanned";
	private static final Logger log = LoggerFactory.getLogger(DomainEvents.class);

	private final ObjectMapper mapper = new ObjectMapper();
	private final StringRedisTemplate redis;
	private final VulaProperties props;
	private Producer<String, String> kafka;

	public DomainEvents(StringRedisTemplate redis, VulaProperties props) {
		this.redis = redis;
		this.props = props;
	}

	@PostConstruct
	void start() {
		String bootstrap = props.kafka() == null ? "" : props.kafka().bootstrap();
		if (bootstrap == null || bootstrap.isBlank()) {
			return;
		}
		try {
			Properties p = new Properties();
			p.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrap);
			p.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class.getName());
			p.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, StringSerializer.class.getName());
			p.put(ProducerConfig.ACKS_CONFIG, "1");
			p.put(ProducerConfig.MAX_BLOCK_MS_CONFIG, "400");
			p.put(ProducerConfig.REQUEST_TIMEOUT_MS_CONFIG, "400");
			p.put(ProducerConfig.LINGER_MS_CONFIG, "5");
			p.put(ProducerConfig.RETRIES_CONFIG, "0");
			p.put(ProducerConfig.CLIENT_ID_CONFIG, "vula-api");
			kafka = new KafkaProducer<>(p);
			log.info("Kafka producer attached to {}", bootstrap);
		} catch (Exception e) {
			log.warn("Kafka producer not started: {}", e.getMessage());
		}
	}

	@PreDestroy
	void stop() {
		if (kafka != null) {
			kafka.close();
		}
	}

	public void emit(String topic, Map<String, Object> payload) {
		Map<String, Object> envelope = new HashMap<>(payload);
		envelope.putIfAbsent("id", UUID.randomUUID().toString());
		envelope.putIfAbsent("at", OffsetDateTime.now().toString());
		envelope.put("topic", topic);
		String json;
		try {
			json = mapper.writeValueAsString(envelope);
		} catch (Exception e) {
			log.warn("Could not serialise {}", topic);
			return;
		}
		try {
			redis.opsForStream().add("vula." + topic, Map.of("payload", json));
		} catch (Exception e) {
			log.warn("Redis stream {} failed: {}", topic, e.getMessage());
		}
		if (kafka != null) {
			try {
				kafka.send(new ProducerRecord<>(topic, String.valueOf(envelope.get("eventId")), json));
			} catch (Exception e) {
				log.warn("Kafka {} failed: {}", topic, e.getMessage());
			}
		}
	}
}
