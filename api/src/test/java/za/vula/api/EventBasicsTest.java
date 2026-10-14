package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.domain.Event;

class EventBasicsTest {
	@Test
	void missingDescriptionIsA400ThatNamesTheField() throws Exception {
		Event e = new Event();
		e.setTitle("Night");
		var m = za.vula.api.service.CatalogService.class.getDeclaredMethod("requireEventBasics", Event.class);
		m.setAccessible(true);
		var ex = assertThrows(java.lang.reflect.InvocationTargetException.class, () -> m.invoke(null, e));
		ApiException api = (ApiException) ex.getCause();
		assertEquals(400, api.getStatus().value());
		assertEquals("Add the event's description", api.getMessage());
	}
}
