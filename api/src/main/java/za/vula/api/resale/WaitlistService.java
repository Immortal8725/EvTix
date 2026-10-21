package za.vula.api.resale;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;
import za.vula.api.domain.ResaleListing;
import za.vula.api.domain.TicketType;
import za.vula.api.domain.User;
import za.vula.api.domain.WaitlistEntry;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.ResaleListingRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.repo.WaitlistRepo;
import za.vula.api.service.NotifyService;

/**
 * Sold-out waiting list that actually holds tickets. A freed ticket is held for the next person for 30 minutes, a fan
 * resale ticket for 15; if they do not buy, it moves to the next person, and only then to everyone.
 */
@Service
public class WaitlistService {
	private final WaitlistRepo waitlist;
	private final TicketTypeRepo types;
	private final EventRepo events;
	private final UserRepo users;
	private final ResaleListingRepo listings;
	private final NotifyService notify;

	public WaitlistService(WaitlistRepo waitlist, TicketTypeRepo types, EventRepo events, UserRepo users, ResaleListingRepo listings,
			NotifyService notify) {
		this.waitlist = waitlist;
		this.types = types;
		this.events = events;
		this.users = users;
		this.listings = listings;
		this.notify = notify;
	}

	/** Called by checkout: refuses tickets that are held for people further up the waiting list. */
	public void guardPrimary(TicketType tt, UUID buyer, int qty) {
		OffsetDateTime now = OffsetDateTime.now();
		List<WaitlistEntry> open = waitlist.findByTicketTypeIdAndStatusAndFlashWindowExpiresAfter(tt.getId(), "notified", now);
		int held = FairResale.heldForOthers(open, buyer, now);
		if (held > 0 && tt.getQuantityAvailable() - held < qty) {
			throw ApiException.conflict("The last " + tt.getName() + " tickets are held for people on the waiting list. Join the list to be next.");
		}
	}

	/** The buyer used their waiting-list offer. */
	@Transactional
	public void claimed(UUID buyer, UUID ticketTypeId) {
		waitlist.findByUserIdAndTicketTypeIdAndStatus(buyer, ticketTypeId, "notified").ifPresent(w -> {
			w.setStatus("claimed");
			waitlist.save(w);
		});
	}

	/** Offer freed primary tickets to the next people in line. */
	@Transactional
	public int offerFreed(UUID eventId) {
		int offered = 0;
		OffsetDateTime now = OffsetDateTime.now();
		for (TicketType tt : types.findByEventIdAndActiveTrueOrderBySortOrderAsc(eventId)) {
			if (tt.getQuantityAvailable() <= 0) continue;
			int open = waitlist.findByTicketTypeIdAndStatusAndFlashWindowExpiresAfter(tt.getId(), "notified", now).size();
			List<WaitlistEntry> waiting = waitlist.findByTicketTypeIdAndStatusOrderByPositionAsc(tt.getId(), "waiting");
			int n = FairResale.toOffer(tt.getQuantityAvailable(), open, waiting.size());
			for (int i = 0; i < n; i++) {
				offer(waiting.get(i), now.plusMinutes(FairResale.PRIMARY_FLASH_MINUTES), "A " + tt.getName() + " ticket is held for you for "
						+ FairResale.PRIMARY_FLASH_MINUTES + " minutes. Open Azantix to buy it.");
				offered++;
			}
		}
		return offered;
	}

	/** A fan listed a ticket: the next person waiting for that type gets first dibs for 15 minutes. */
	@Transactional
	public void offerResale(ResaleListing listing) {
		List<WaitlistEntry> waiting = waitlist.findByTicketTypeIdAndStatusOrderByPositionAsc(listing.getTicketTypeId(), "waiting");
		if (waiting.isEmpty()) return;
		OffsetDateTime until = OffsetDateTime.now().plusMinutes(FairResale.RESALE_FIRST_DIBS_MINUTES);
		WaitlistEntry w = waiting.get(0);
		listing.setReservedFor(w.getUserId());
		listing.setReservedUntil(until);
		listings.save(listing);
		offer(w, until, "A fan is reselling a ticket at R" + listing.getAskingPrice() + ". It is yours for "
				+ FairResale.RESALE_FIRST_DIBS_MINUTES + " minutes. Open Azantix › Resale to buy it.");
	}

	private void offer(WaitlistEntry w, OffsetDateTime until, String text) {
		w.setStatus("notified");
		w.setNotifiedAt(OffsetDateTime.now());
		w.setFlashWindowExpires(until);
		waitlist.save(w);
		User u = users.findById(w.getUserId()).orElse(null);
		String title = events.findById(w.getEventId()).map(Event::getTitle).orElse("your event");
		if (u != null) notify.whatsapp(u, "waitlist_available", title + ": " + text);
	}

	/** Every minute: lapsed offers go to the back as expired, and the ticket moves to the next person. */
	@Scheduled(fixedDelay = 60_000, initialDelay = 30_000)
	@Transactional
	public void rollOn() {
		OffsetDateTime now = OffsetDateTime.now();
		java.util.Set<UUID> eventsToOffer = new java.util.HashSet<>();
		for (WaitlistEntry w : waitlist.findByStatusAndFlashWindowExpiresBefore("notified", now)) {
			w.setStatus("expired");
			waitlist.save(w);
			eventsToOffer.add(w.getEventId());
			for (ResaleListing l : listings.findByTicketTypeIdAndStatus(w.getTicketTypeId(), "listed")) {
				if (w.getUserId().equals(l.getReservedFor())) {
					l.setReservedFor(null);
					l.setReservedUntil(null);
					listings.save(l);
					offerResale(l);
				}
			}
		}
		for (UUID e : eventsToOffer) offerFreed(e);
	}
}
