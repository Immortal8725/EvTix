package za.vula.api.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

/** Background jobs (hold reaper, on-sale clock, alert monitor, forecast) each get a thread, so one slow job cannot hold up the waiting room. */
@Configuration
public class SchedulerConfig {
	@Bean
	public ThreadPoolTaskScheduler taskScheduler() {
		ThreadPoolTaskScheduler s = new ThreadPoolTaskScheduler();
		s.setPoolSize(4);
		s.setThreadNamePrefix("jobs-");
		return s;
	}
}
