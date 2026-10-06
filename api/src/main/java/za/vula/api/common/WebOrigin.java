package za.vula.api.common;

/** Share and invite links are absolute. A relative path never leaves the server. */
public final class WebOrigin {
	/** Public site. Override with PUBLIC_WEB_URL. */
	public static final String DEFAULT = "https://azantix.co.za";

	private WebOrigin() {}

	public static String join(String base, String path) {
		String root = base == null || base.isBlank() ? DEFAULT : base.trim();
		while (root.endsWith("/")) {
			root = root.substring(0, root.length() - 1);
		}
		String tail = path == null || path.isBlank() ? "/" : path;
		if (!tail.startsWith("/")) {
			tail = "/" + tail;
		}
		String url = root + tail;
		if (!url.startsWith("https://") && !url.startsWith("http://")) {
			throw new IllegalArgumentException("Invite links must be absolute");
		}
		return url;
	}

	public static String host(String base) {
		String root = base == null || base.isBlank() ? DEFAULT : base.trim();
		java.net.URI uri = java.net.URI.create(root);
		String host = uri.getHost();
		return host == null || host.isBlank() ? "azantix.co.za" : host;
	}
}
