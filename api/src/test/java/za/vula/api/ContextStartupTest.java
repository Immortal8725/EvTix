package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.ActiveProfiles;

/**
 * Starts the whole Spring context (every bean, controller and config) against an in-memory H2 database,
 * so duplicate bean names, missing dependencies or circular wiring fail CI instead of a Render deploy.
 */
@SpringBootTest(properties = {
		"spring.datasource.url=jdbc:h2:mem:startup;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,KEY,YEAR,MONTH,DAY",
		"spring.datasource.username=sa",
		"spring.datasource.password=",
		"spring.datasource.driver-class-name=org.h2.Driver",
		"spring.flyway.enabled=false",
		"spring.jpa.hibernate.ddl-auto=create-drop",
		"vula.demo=false",
		"spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
		"spring.task.scheduling.enabled=false" })
@ActiveProfiles("dev")
class ContextStartupTest {
	@Autowired ApplicationContext ctx;

	@Test
	void contextStarts() {
		assertTrue(ctx.getBeanDefinitionCount() > 50);
	}
}
