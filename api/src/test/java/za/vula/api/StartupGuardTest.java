package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.InputStream;
import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import za.vula.api.config.StartupGuard;
import za.vula.api.seed.DemoSeeder;

class StartupGuardTest {
	static final String JWT = "prod-jwt-0123456789abcdef0123456789abcdef";
	static final String QR = "prod-qr-fedcba9876543210fedcba9876543210";

	@Test
	void unsetEnvironmentIsProduction() {
		assertTrue(StartupGuard.isProduction(null));
		assertTrue(StartupGuard.isProduction(""));
		assertTrue(StartupGuard.isProduction("production"));
		assertTrue(StartupGuard.isProduction("staging"));
		assertFalse(StartupGuard.isProduction("development"));
		assertFalse(StartupGuard.isProduction("DEV"));
	}

	@Test
	void productionRefusesMissingOrDefaultSecrets() {
		assertThrows(IllegalStateException.class, () -> StartupGuard.check("production", null, QR, false));
		assertThrows(IllegalStateException.class, () -> StartupGuard.check("production", JWT, "", false));
		assertThrows(IllegalStateException.class,
				() -> StartupGuard.check("production", StartupGuard.DEV_JWT_SECRET, QR, false));
		assertThrows(IllegalStateException.class,
				() -> StartupGuard.check(null, JWT, StartupGuard.DEV_QR_SECRET, false));
		assertThrows(IllegalStateException.class, () -> StartupGuard.check("production", "short", QR, false));
		assertThrows(IllegalStateException.class, () -> StartupGuard.check("production", JWT, JWT, false));
		assertDoesNotThrow(() -> StartupGuard.check("production", JWT, QR, false));
	}

	@Test
	void demoModeNeverRunsInProduction() {
		IllegalStateException e = assertThrows(IllegalStateException.class,
				() -> StartupGuard.check("production", JWT, QR, true));
		assertTrue(e.getMessage().contains("VULA_DEMO"));
		assertThrows(IllegalStateException.class, () -> StartupGuard.check(null, JWT, QR, true));
	}

	@Test
	void localDevStillWorksWithDevDefaults() {
		assertDoesNotThrow(() -> StartupGuard.check("development", StartupGuard.DEV_JWT_SECRET,
				StartupGuard.DEV_QR_SECRET, true));
		assertEquals(1, StartupGuard.problems("development", "", StartupGuard.DEV_QR_SECRET, true).size());
	}

	@Test
	void baseConfigHasNoSecretsAndDemoOffWhileDevProfileHasThem() throws Exception {
		Properties base = yaml("application.yml");
		assertEquals("${VULA_ENV:production}", base.getProperty("vula.env"));
		assertEquals("${VULA_DEMO:false}", base.getProperty("vula.demo"));
		assertEquals("${JWT_SECRET:}", base.getProperty("vula.jwt.secret"));
		assertEquals("${QR_HMAC_SECRET:}", base.getProperty("vula.qr.hmac-secret"));
		Properties dev = yaml("application-dev.yml");
		assertEquals("${VULA_ENV:development}", dev.getProperty("vula.env"));
		assertTrue(dev.getProperty("vula.jwt.secret").contains(StartupGuard.DEV_JWT_SECRET));
	}

	@Test
	void everyDemoSeederOnlyLoadsWhenDemoIsExplicitlyTrue() {
		for (Class<?> seeder : new Class<?>[] {DemoSeeder.class, za.vula.api.seed.GrowthSeeder.class,
				za.vula.api.seed.PhaseSeeder.class, za.vula.api.seed.CrewSeeder.class}) {
			ConditionalOnProperty c = seeder.getAnnotation(ConditionalOnProperty.class);
			assertNotNull(c, seeder.getSimpleName() + " must be conditional on vula.demo");
			assertEquals("vula", c.prefix());
			assertEquals("demo", c.name()[0]);
			assertEquals("true", c.havingValue());
			assertFalse(c.matchIfMissing());
		}
	}

	private static Properties yaml(String name) throws Exception {
		YamlPropertiesFactoryBean f = new YamlPropertiesFactoryBean();
		ClassPathResource r = new ClassPathResource(name);
		try (InputStream ignored = r.getInputStream()) {
			f.setResources(r);
		}
		return f.getObject();
	}
}
