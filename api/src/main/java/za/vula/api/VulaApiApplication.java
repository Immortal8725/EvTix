package za.vula.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;
import za.vula.api.config.StartupGuard;

@SpringBootApplication
@EnableScheduling
@ConfigurationPropertiesScan
public class VulaApiApplication {

	public static void main(String[] args) {
		SpringApplication app = new SpringApplication(VulaApiApplication.class);
		// Runs before any bean (database, Flyway, seeders) is created.
		app.addInitializers(ctx -> {
			var env = ctx.getEnvironment();
			StartupGuard.check(env.getProperty("vula.env"), env.getProperty("vula.jwt.secret"),
					env.getProperty("vula.qr.hmac-secret"), env.getProperty("vula.demo", Boolean.class, false));
		});
		app.run(args);
	}
}
