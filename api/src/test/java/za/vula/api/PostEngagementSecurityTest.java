package za.vula.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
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

/** Reacting, commenting and deleting comments all require a signed-in member. */
@SpringBootTest(properties = {
		"spring.datasource.url=jdbc:h2:mem:engage;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;NON_KEYWORDS=VALUE,KEY,YEAR,MONTH,DAY",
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
class PostEngagementSecurityTest {
	private static final String POST = "11111111-1111-1111-1111-111111111111";
	private static final String COMMENT = "22222222-2222-2222-2222-222222222222";

	@Autowired MockMvc mvc;

	@Test
	void reactingRequiresSignIn() throws Exception {
		mvc.perform(post("/api/v1/posts/" + POST + "/react")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"emoji\":\"FIRE\"}"))
				.andExpect(status().isUnauthorized());
		mvc.perform(post("/api/v1/posts/" + POST + "/like"))
				.andExpect(status().isUnauthorized());
	}

	@Test
	void commentingAndDeletingRequireSignIn() throws Exception {
		mvc.perform(post("/api/v1/posts/" + POST + "/comments")
						.contentType(MediaType.APPLICATION_JSON)
						.content("{\"body\":\"Hello\"}"))
				.andExpect(status().isUnauthorized());
		mvc.perform(delete("/api/v1/posts/" + POST + "/comments/" + COMMENT))
				.andExpect(status().isUnauthorized());
	}

	@Test
	void readingCommentsIsPublic() throws Exception {
		// Public route: it must get past security (the H2 test schema has no posts table, so the
		// controller may answer 404/500, but never 401/403).
		int status = mvc.perform(get("/api/v1/posts/" + POST + "/comments"))
				.andReturn().getResponse().getStatus();
		org.junit.jupiter.api.Assertions.assertTrue(status != 401 && status != 403, "status was " + status);
	}
}
