package za.vula.api;

import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/** The ranked feed and interaction log are public; Not interested / Mute need a signed-in member. */
@SpringBootTest(properties = {
		"spring.datasource.url=jdbc:h2:mem:feedalgo;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,KEY,YEAR,MONTH,DAY",
		"spring.datasource.username=sa",
		"spring.datasource.password=",
		"spring.datasource.driver-class-name=org.h2.Driver",
		"spring.flyway.enabled=false",
		"spring.jpa.hibernate.ddl-auto=create-drop",
		"vula.demo=false",
		"spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
		"spring.task.scheduling.enabled=false" })
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class FeedSecurityTest {
	private static final String POST = "11111111-1111-1111-1111-111111111111";

	@Autowired MockMvc mvc;

	@Test
	void feedbackRequiresSignIn() throws Exception {
		mvc.perform(post("/api/v1/posts/" + POST + "/feedback")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"action\":\"NOT_INTERESTED\"}"))
				.andExpect(status().isUnauthorized());
	}

	@Test
	void rankedFeedIsPublic() throws Exception {
		int status = mvc.perform(get("/api/v1/posts/feed?mode=for_you&city=Pretoria"))
				.andReturn().getResponse().getStatus();
		assertNotEquals(401, status);
		assertNotEquals(403, status);
	}

	@Test
	void interactionLoggingIsPublic() throws Exception {
		int status = mvc.perform(post("/api/v1/feed/interactions")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"targetType\":\"POST\",\"targetId\":\"" + POST + "\",\"action\":\"OPEN\"}"))
				.andReturn().getResponse().getStatus();
		assertNotEquals(401, status);
		assertNotEquals(403, status);
	}
}
