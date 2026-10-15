package za.vula.api.media;

import static org.junit.jupiter.api.Assertions.*;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;

class SupabaseImageStoreTest {
	@Test
	void talksToSupabaseStorageRest() throws Exception {
		List<String> seen = new CopyOnWriteArrayList<>();
		HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
		server.createContext("/", ex -> {
			seen.add(ex.getRequestMethod() + " " + ex.getRequestURI().getPath() + " " + ex.getRequestHeaders().getFirst("Authorization")
					+ " " + ex.getRequestHeaders().getFirst("x-upsert"));
			int code = ex.getRequestURI().getPath().contains("fail") ? 500 : 200;
			ex.sendResponseHeaders(code, 2);
			ex.getResponseBody().write("{}".getBytes());
			ex.close();
		});
		server.start();
		try {
			String base = "http://127.0.0.1:" + server.getAddress().getPort();
			SupabaseImageStore s = new SupabaseImageStore(base + "/", "service-key", "azantix-media");
			s.ensureBucket();
			s.put("gallery/e/x.jpg", new byte[] {1, 2, 3}, "image/jpeg");
			s.delete("gallery/e/x.jpg");
			assertEquals(base + "/storage/v1/object/public/azantix-media/gallery/e/x.jpg", s.url("gallery/e/x.jpg"));
			assertTrue(seen.contains("POST /storage/v1/bucket Bearer service-key null"));
			assertTrue(seen.contains("POST /storage/v1/object/azantix-media/gallery/e/x.jpg Bearer service-key true"));
			assertTrue(seen.contains("DELETE /storage/v1/object/azantix-media/gallery/e/x.jpg Bearer service-key null"));
			assertThrows(ApiException.class, () -> s.put("fail/x.jpg", new byte[] {1}, "image/jpeg"));
		} finally {
			server.stop(0);
		}
	}
}
