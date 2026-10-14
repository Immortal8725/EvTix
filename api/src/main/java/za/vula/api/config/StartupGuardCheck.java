package za.vula.api.config;

import org.springframework.stereotype.Component;

/** Second line of defence when the app is started without VulaApiApplication.main (for example a test slice). */
@Component
public class StartupGuardCheck {
	public StartupGuardCheck(VulaProperties props) {
		StartupGuard.check(props.env(), props.jwt() == null ? null : props.jwt().secret(),
				props.qr() == null ? null : props.qr().hmacSecret(), props.demo());
	}
}
