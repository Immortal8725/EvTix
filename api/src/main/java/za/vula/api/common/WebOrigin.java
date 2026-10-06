package za.vula.api.common;

/** Share and invite links are absolute. A relative path never leaves the server. */
public final class WebOrigin {
	private WebOrigin() {}

	public static String join(String base, String path) {
		String root = base == null || base.isBlank() ? "http://127.0.0.1:43123" : base.trim();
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
}
