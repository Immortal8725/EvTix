package za.vula.api.checkout;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class CheckoutFunnelListener {
	private static final Logger log = LoggerFactory.getLogger(CheckoutFunnelListener.class);
	private final CheckoutFunnelService funnel;

	public CheckoutFunnelListener(CheckoutFunnelService funnel) {
		this.funnel = funnel;
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
	public void onStarted(CheckoutFunnelEvents.Started e) {
		try {
			funnel.startedByOrder(e.orderId());
		} catch (Exception ex) {
			log.warn("Checkout tracking skipped: {}", ex.getClass().getSimpleName());
		}
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
	public void onRedirected(CheckoutFunnelEvents.Redirected e) {
		try {
			funnel.redirectedByOrder(e.orderId(), e.provider(), e.providerRef());
		} catch (Exception ex) {
			log.warn("Checkout tracking skipped: {}", ex.getClass().getSimpleName());
		}
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
	public void onSettled(CheckoutFunnelEvents.Settled e) {
		try {
			if (e.paystackData() != null) {
				funnel.paystackOutcome(e.orderId(), e.ok(), e.paystackData());
			} else {
				funnel.outcome(e.orderId(), e.ok(), e.provider(), e.channel(), e.reason());
			}
		} catch (Exception ex) {
			log.warn("Checkout tracking skipped: {}", ex.getClass().getSimpleName());
		}
	}
}
