package za.vula.api.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.lang.reflect.Constructor;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Organizer;
import za.vula.api.domain.PromoCode;
import za.vula.api.domain.User;
import za.vula.api.repo.OrganizerRepo;
import za.vula.api.repo.PromoCodeRepo;

/** Organisers can pause and resume only their own promo codes. */
class PromoPauseTest {
	final Map<Class<?>, Object> deps = new HashMap<>();
	GrowthService growth;
	final User nomsa = new User();
	final Organizer org = new Organizer();
	final PromoCode code = new PromoCode();

	@BeforeEach
	void setUp() throws Exception {
		Constructor<?> c = GrowthService.class.getConstructors()[0];
		Object[] args = new Object[c.getParameterCount()];
		for (int i = 0; i < args.length; i++) {
			Class<?> t = c.getParameterTypes()[i];
			args[i] = deps.computeIfAbsent(t, k -> t.isPrimitive() ? null : mock(t));
		}
		growth = (GrowthService) c.newInstance(args);
		nomsa.setId(UUID.randomUUID());
		org.setId(UUID.randomUUID());
		code.setId(UUID.randomUUID());
		code.setOrganizerId(org.getId());
		code.setCode("STUDENT15");
		code.setDiscountType("percent");
		code.setActive(true);
		when(((OrganizerRepo) deps.get(OrganizerRepo.class)).findByUserId(nomsa.getId())).thenReturn(Optional.of(org));
		when(((PromoCodeRepo) deps.get(PromoCodeRepo.class)).findById(code.getId())).thenReturn(Optional.of(code));
	}

	@Test
	void ownerPausesAndResumes() {
		assertEquals(false, growth.setPromoActive(nomsa, code.getId(), false).get("active"));
		assertFalse(code.isActive());
		assertEquals(true, growth.setPromoActive(nomsa, code.getId(), true).get("active"));
	}

	@Test
	void anotherOrganiserCannot() {
		User other = new User();
		other.setId(UUID.randomUUID());
		Organizer theirs = new Organizer();
		theirs.setId(UUID.randomUUID());
		when(((OrganizerRepo) deps.get(OrganizerRepo.class)).findByUserId(other.getId())).thenReturn(Optional.of(theirs));
		assertThrows(ApiException.class, () -> growth.setPromoActive(other, code.getId(), false));
		verify((PromoCodeRepo) deps.get(PromoCodeRepo.class), never()).save(any());
	}

	@Test
	void nonOrganiserCannot() {
		User buyer = new User();
		buyer.setId(UUID.randomUUID());
		assertThrows(ApiException.class, () -> growth.setPromoActive(buyer, code.getId(), false));
	}
}
