package za.vula.api.web;

public final class PublicCacheFilterAccess {
	public static boolean cacheable(String m, String p, String a) {
		return PublicCacheFilter.cacheable(m, p, a);
	}
}
