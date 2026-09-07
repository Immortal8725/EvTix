package za.vula.api.service;

import org.springframework.stereotype.Service;
import za.vula.api.domain.NotificationLog;
import za.vula.api.domain.User;
import za.vula.api.repo.NotificationRepo;

@Service
public class NotifyService {
	private final NotificationRepo repo;

	public NotifyService(NotificationRepo repo) {
		this.repo = repo;
	}

	public NotificationLog send(User user, String channel, String template, String body) {
		NotificationLog log = new NotificationLog();
		log.setUserId(user == null ? null : user.getId());
		log.setChannel(channel);
		log.setTemplate(template);
		log.setRecipient(user == null ? "" : user.getPhone());
		log.setBody(body);
		log.setStatus("sent");
		return repo.save(log);
	}

	public NotificationLog whatsapp(User user, String template, String body) {
		return send(user, "whatsapp", template, body);
	}

	public NotificationLog email(User user, String template, String body) {
		return send(user, "email", template, body);
	}
}
