package za.vula.api.split;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import za.vula.api.common.PhoneMask;
import za.vula.api.common.WebOrigin;
import za.vula.api.config.VulaProperties;
import za.vula.api.domain.Event;
import za.vula.api.domain.GroupBooking;
import za.vula.api.domain.GroupMember;
import za.vula.api.repo.EventRepo;
import za.vula.api.repo.GroupBookingRepo;
import za.vula.api.repo.GroupMemberRepo;
import za.vula.api.repo.OrderRepo;
import za.vula.api.repo.TicketTypeRepo;
import za.vula.api.repo.UserRepo;
import za.vula.api.resale.WaitlistService;
import za.vula.api.service.NotifyService;

/**
 * Settles splits after their payment deadline.
 * Unpaid seats go to the group's circle (the leader, the friends who paid and anyone they share the link with)
 * for a short window, then back on sale. If nobody paid, every hold is released straight away.
 */
@Service
public class SplitDeadlineService {
	private final GroupBookingRepo groups;
	private final GroupMemberRepo members;
	private final OrderRepo orders;
	private final TicketTypeRepo types;
	private final EventRepo events;
	private final UserRepo users;
	private final NotifyService notify;
	private final WaitlistService waitlist;
	private final VulaProperties props;
	private final int circleMinutes;

	public SplitDeadlineService(GroupBookingRepo groups, GroupMemberRepo members, OrderRepo orders, TicketTypeRepo types,
			EventRepo events, UserRepo users, NotifyService notify, WaitlistService waitlist, VulaProperties props,
			@Value("${VULA_SPLIT_CIRCLE_MINUTES:120}") int circleMinutes) {
		this.groups = groups;
		this.members = members;
		this.orders = orders;
		this.types = types;
		this.events = events;
		this.users = users;
		this.notify = notify;
		this.waitlist = waitlist;
		this.props = props;
		this.circleMinutes = circleMinutes;
	}

	@Scheduled(fixedDelayString = "${VULA_SPLIT_DEADLINE_MS:60000}", initialDelay = 45_000)
	@Transactional
	public void sweep() {
		settle(OffsetDateTime.now());
	}

	/** Returns how many groups changed. Public so tests and admins can run one pass. */
	@Transactional
	public int settle(OffsetDateTime now) {
		int changed = 0;
		for (GroupBooking g : groups.findTop200ByStatusInAndPaymentDeadlineBeforeOrderByPaymentDeadlineAsc(
				List.of(SplitDeadlineRules.GROUP_OPEN, SplitDeadlineRules.GROUP_CIRCLE), now)) {
			if (SplitDeadlineRules.GROUP_OPEN.equals(g.getStatus())) {
				changed += atDeadline(g, now) ? 1 : 0;
			} else {
				changed += closeCircle(g, now) ? 1 : 0;
			}
		}
		return changed;
	}

	private boolean atDeadline(GroupBooking g, OffsetDateTime now) {
		List<GroupMember> rows = members.findByGroupBookingId(g.getId());
		int paid = 0;
		List<GroupMember> unpaid = new ArrayList<>();
		for (GroupMember m : rows) {
			if (SplitDeadlineRules.paid(m.getStatus())) {
				paid++;
			} else if (!SplitDeadlineRules.finished(m.getStatus())) {
				if (m.getOrderId() != null && orderLive(m.getOrderId())) {
					return false; // someone is mid-payment; look again on the next pass
				}
				unpaid.add(m);
			}
		}
		Event event = events.findById(g.getEventId()).orElse(null);
		String title = event == null ? "your event" : event.getTitle();
		switch (SplitDeadlineRules.atDeadline(paid, unpaid.size())) {
			case CLOSE -> {
				g.setStatus(SplitDeadlineRules.GROUP_CLOSED);
				groups.save(g);
				return true;
			}
			case RELEASE_ALL -> {
				int freed = release(g, unpaid, now);
				g.setStatus(SplitDeadlineRules.GROUP_EXPIRED);
				groups.save(g);
				tell(g, rows, "split_expired", "Nobody paid for the split on " + title
						+ " before the deadline, so the " + freed + " held tickets are back on sale.");
				offerFreed(g, freed);
				return true;
			}
			default -> {
				OffsetDateTime until = now.plus(SplitDeadlineRules.circleWindow(circleMinutes));
				String url = WebOrigin.join(props.publicWeb(), "/split/" + g.getId());
				long mins = SplitDeadlineRules.circleWindow(circleMinutes).toMinutes();
				tell(g, rows, "split_circle", unpaid.size() + " seat(s) in your split for " + title
						+ " weren't paid in time. Your circle has " + mins
						+ " minutes to take them before they go back on sale. Share: " + url);
				List<GroupMember> gone = new ArrayList<>();
				for (GroupMember m : unpaid) {
					if (!SplitDeadlineRules.groupHoldsSeat(m.getOrderId())) {
						if (!rehold(g)) {
							gone.add(m);
							continue;
						}
						m.setOrderId(null);
					}
					m.setStatus(SplitDeadlineRules.SEAT_CIRCLE);
					m.setCircleOfferUntil(until);
					m.setPaymentWindowEnd(until);
					// An open seat: whoever the circle shares the link with can take it.
					m.setInvitedPhone("unassigned");
					members.save(m);
				}
				for (GroupMember m : gone) {
					m.setStatus(SplitDeadlineRules.SEAT_RELEASED);
					m.setReleasedAt(now);
					members.save(m);
				}
				g.setStatus(gone.size() == unpaid.size() ? SplitDeadlineRules.GROUP_CLOSED : SplitDeadlineRules.GROUP_CIRCLE);
				groups.save(g);
				return true;
			}
		}
	}

	private boolean closeCircle(GroupBooking g, OffsetDateTime now) {
		List<GroupMember> rows = members.findByGroupBookingId(g.getId());
		List<GroupMember> lapsed = new ArrayList<>();
		boolean waiting = false;
		for (GroupMember m : rows) {
			if (!SplitDeadlineRules.SEAT_CIRCLE.equals(m.getStatus())) {
				continue;
			}
			if (m.getOrderId() != null && orderLive(m.getOrderId())) {
				waiting = true;
			} else if (m.getCircleOfferUntil() == null || !now.isBefore(m.getCircleOfferUntil())) {
				lapsed.add(m);
			} else {
				waiting = true;
			}
		}
		if (lapsed.isEmpty() && waiting) {
			return false;
		}
		int freed = release(g, lapsed, now);
		if (!waiting) {
			g.setStatus(SplitDeadlineRules.GROUP_CLOSED);
			groups.save(g);
		}
		if (freed > 0) {
			Event event = events.findById(g.getEventId()).orElse(null);
			tell(g, rows, "split_released", freed + " unclaimed seat(s) from your split for "
					+ (event == null ? "your event" : event.getTitle()) + " are back on sale.");
			offerFreed(g, freed);
		}
		return true;
	}

	/** Gives seats the group still holds back to stock and marks them released. Returns seats returned to stock. */
	private int release(GroupBooking g, List<GroupMember> seats, OffsetDateTime now) {
		int toStock = 0;
		for (GroupMember m : seats) {
			if (SplitDeadlineRules.groupHoldsSeat(m.getOrderId())) {
				toStock++;
			}
			m.setStatus(SplitDeadlineRules.SEAT_RELEASED);
			m.setReleasedAt(now);
			members.save(m);
		}
		if (toStock > 0) {
			final int n = toStock;
			types.lockById(g.getTicketTypeId()).ifPresent(tt -> {
				int fromHold = Math.min(n, tt.getQuantityHeld());
				tt.setQuantityHeld(tt.getQuantityHeld() - fromHold);
				tt.setQuantityAvailable(tt.getQuantityAvailable() + n);
				types.save(tt);
			});
		}
		return toStock;
	}

	/** A seat whose order lapsed went back to stock; take it again for the circle if stock allows. */
	private boolean rehold(GroupBooking g) {
		return types.lockById(g.getTicketTypeId()).map(tt -> {
			if (tt.getQuantityAvailable() <= 0) {
				return false;
			}
			tt.setQuantityAvailable(tt.getQuantityAvailable() - 1);
			tt.setQuantityHeld(tt.getQuantityHeld() + 1);
			types.save(tt);
			return true;
		}).orElse(false);
	}

	private boolean orderLive(UUID orderId) {
		return orders.findById(orderId).map(o -> SplitDeadlineRules.orderLive(o.getStatus())).orElse(false);
	}

	private void offerFreed(GroupBooking g, int freed) {
		if (freed > 0 && waitlist != null) {
			try {
				waitlist.offerFreed(g.getEventId());
			} catch (RuntimeException ignored) {
				// The waitlist sweep picks it up later.
			}
		}
	}

	/** WhatsApp the leader and every member we know, once each. */
	private void tell(GroupBooking g, List<GroupMember> rows, String template, String text) {
		Set<UUID> sent = new LinkedHashSet<>();
		sent.add(g.getLeaderUserId());
		for (GroupMember m : rows) {
			if (m.getUserId() != null) {
				sent.add(m.getUserId());
			}
		}
		for (UUID id : sent) {
			users.findById(id).ifPresent(u -> safe(() -> notify.whatsapp(u, template, text)));
		}
		for (GroupMember m : rows) {
			if (m.getUserId() == null && !PhoneMask.openSeat(m.getInvitedPhone())) {
				users.findByPhone(m.getInvitedPhone())
						.filter(u -> !sent.contains(u.getId()))
						.ifPresent(u -> safe(() -> notify.whatsapp(u, template, text)));
			}
		}
	}

	private static void safe(Runnable r) {
		try {
			r.run();
		} catch (RuntimeException ignored) {
			// A failed message must not undo the release.
		}
	}
}
