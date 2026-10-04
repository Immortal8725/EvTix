package za.vula.api.service;

import java.time.OffsetDateTime;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import za.vula.api.campus.GeoNotice;
import za.vula.api.domain.Event;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.repo.NotificationRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.UserRepo;

@Service
public class GeoNoticeService {
	private static final Logger log = LoggerFactory.getLogger(GeoNoticeService.class);
	private final UserRepo users;
	private final TicketTypeRepo types;
	private final NotificationRepo notifications;
	private final NotifyService notify;

	public GeoNoticeService(UserRepo users, TicketTypeRepo types, NotificationRepo notifications, NotifyService notify) {
		this.users = users;
		this.types = types;
		this.notifications = notifications;
		this.notify = notify;
	}

	public void onChange(Event event) {
		if (event == null || !"published".equals(event.getStatus()) || event.getCity() == null || event.getCity().isBlank()) {
			return;
		}
		try {
			boolean paid = paid(event);
			String body = GeoNotice.message(event.getTitle(), event.getCity(), event.getSlug(), paid);
			String template = GeoNotice.template(event.getId().toString());
			OffsetDateTime since = OffsetDateTime.now().minus(GeoNotice.WINDOW);
			for (User user : users.findAll()) {
				if (!user.isActive()) {
					continue;
				}
				if (!GeoNotice.matches(user.isCityNotices(), user.getCity(), user.isCampusVerified(), user.getCampus(),
						user.getAffiliations(), event.getCity(), event.isStudentGated(), event.getCampus(),
						event.getActivity())) {
					continue;
				}
				long recent = notifications.countByUserIdAndChannelAndTemplateStartingWithAndSentAtAfter(user.getId(),
						"inapp", GeoNotice.TEMPLATE_PREFIX, since);
				boolean already = notifications.existsByUserIdAndChannelAndTemplateAndSentAtAfter(user.getId(), "inapp",
						template, since);
				if (!GeoNotice.allowSend(recent, already)) {
					continue;
				}
				notify.inApp(user, template, body);
				if (GeoNotice.whatsAppForThisEvent(user.isCityNotices(), user.isWhatsappOptIn())) {
					notify.whatsapp(user, template, body);
				}
			}
		} catch (Exception e) {
			log.warn("City notice skipped");
		}
	}

	private boolean paid(Event event) {
		for (TicketType type : types.findByEventIdAndActiveTrueOrderBySortOrderAsc(event.getId())) {
			if (type.getPrice() != null && type.getPrice().signum() > 0) {
				return true;
			}
		}
		return false;
	}
}
