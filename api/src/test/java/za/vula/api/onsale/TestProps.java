package za.vula.api.onsale;

import za.vula.api.config.VulaProperties;

final class TestProps {
	static VulaProperties props() {
		return new VulaProperties(false, new VulaProperties.Jwt("x", 24, 30), new VulaProperties.Qr("test-master", 4, null), null, null,
				null, null, null, null, null, null, null, null, "test");
	}
}
