package za.vula.api.media;

import static org.junit.jupiter.api.Assertions.*;

import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import za.vula.api.common.ApiException;
import za.vula.api.common.HttpAccess;

class MediaRulesTest {
	static byte[] jpeg(int w, int h) throws Exception {
		BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
		for (int x = 0; x < w; x++) for (int y = 0; y < h; y++) img.setRGB(x, y, x < w / 2 ? Color.RED.getRGB() : Color.BLUE.getRGB());
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		ImageIO.write(img, "jpg", out);
		return out.toByteArray();
	}

	/** Inserts an EXIF APP1 block (big-endian) with orientation and a fake GPS marker right after SOI. */
	static byte[] withExif(byte[] jpg, int orientation) {
		byte[] gps = "GPS-26.2041,28.0473".getBytes(StandardCharsets.US_ASCII);
		ByteArrayOutputStream tiff = new ByteArrayOutputStream();
		tiff.writeBytes(new byte[] {'M', 'M', 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, (byte) orientation, 0, 0, 0, 0, 0, 0});
		tiff.writeBytes(gps);
		byte[] t = tiff.toByteArray();
		int len = 2 + 6 + t.length;
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		out.write(0xFF); out.write(0xD8);
		out.write(0xFF); out.write(0xE1); out.write(len >> 8); out.write(len & 0xFF);
		out.writeBytes("Exif\0\0".getBytes(StandardCharsets.US_ASCII));
		out.writeBytes(t);
		out.write(jpg, 2, jpg.length - 2);
		return out.toByteArray();
	}

	@Test
	void reencodeStripsExifAndGpsAndAppliesRotation() throws Exception {
		byte[] raw = withExif(jpeg(400, 200), 6);
		assertEquals(6, ImageProcessor.orientation(raw));
		ImageProcessor.Processed p = ImageProcessor.process(raw);
		String s = new String(p.full(), StandardCharsets.ISO_8859_1);
		assertFalse(s.contains("Exif"));
		assertFalse(s.contains("GPS"));
		BufferedImage out = ImageIO.read(new ByteArrayInputStream(p.full()));
		assertEquals(200, out.getWidth());
		assertEquals(400, out.getHeight());
		// Rotated 90° clockwise: the red left half is now the top half.
		assertTrue(new Color(out.getRGB(100, 50)).getRed() > 200);
		assertTrue(new Color(out.getRGB(100, 350)).getBlue() > 200);
	}

	@Test
	void makesSmallThumbnailAndCapsFullSize() throws Exception {
		ImageProcessor.Processed p = ImageProcessor.process(jpeg(3000, 1500));
		assertEquals(2048, p.width());
		BufferedImage t = ImageIO.read(new ByteArrayInputStream(p.thumb()));
		assertEquals(480, t.getWidth());
	}

	@Test
	void rejectsNonImagesByBytesNotName() throws Exception {
		assertThrows(ApiException.class, () -> ImageProcessor.process("<svg onload=alert(1)>hello world".getBytes()));
		assertThrows(ApiException.class, () -> ImageProcessor.process(new byte[0]));
		assertThrows(ApiException.class, () -> ImageProcessor.process(new byte[ImageProcessor.MAX_BYTES + 1]));
		assertThrows(ApiException.class, () -> ImageProcessor.process(jpeg(100, 80)));
		byte[] webp = "RIFF\0\0\0\0WEBPVP8 ".getBytes(StandardCharsets.ISO_8859_1);
		assertEquals("webp", ImageProcessor.sniff(webp));
		ApiException ex = assertThrows(ApiException.class, () -> ImageProcessor.process(webp));
		assertTrue(ex.getMessage().contains("JPG or PNG"));
	}

	@Test
	void onlyOrganiserOrBookedShootersUpload() {
		assertTrue(GalleryRules.canUpload(true, false));
		assertTrue(GalleryRules.canUpload(false, true));
		assertFalse(GalleryRules.canUpload(false, false));
		assertTrue(GalleryRules.isShooter("photographer", null));
		assertTrue(GalleryRules.isShooter("bar", "sound, videographer"));
		assertFalse(GalleryRules.isShooter("security", "security,bar"));
	}

	@Test
	void galleryOpensAtStartAndHasLimits() {
		OffsetDateTime now = OffsetDateTime.now();
		assertThrows(ApiException.class, () -> GalleryRules.requireOpen(now.plusHours(1), now));
		assertDoesNotThrow(() -> GalleryRules.requireOpen(now.minusHours(1), now));
		assertThrows(ApiException.class, () -> GalleryRules.requireRoom(GalleryRules.MAX_PHOTOS));
		assertThrows(ApiException.class, () -> GalleryRules.caption("x".repeat(161)));
	}

	@Test
	void mediaRouteOnlyServesServerKeys() {
		String id = "123e4567-e89b-12d3-a456-426614174000";
		assertTrue(GalleryRules.safeKey("banner/" + id + ".jpg"));
		assertTrue(GalleryRules.safeKey("gallery/" + id + "/" + id + "_t.jpg"));
		assertFalse(GalleryRules.safeKey("../etc/passwd"));
		assertFalse(GalleryRules.safeKey("gallery/" + id + "/../x.jpg"));
		assertTrue(HttpAccess.openGet("/api/v1/media/banner/" + id + ".jpg"));
		assertTrue(HttpAccess.openGet("/api/v1/events/" + id + "/gallery"));
	}

	@Test
	void bannerLinksStaySupported() {
		assertEquals("https://cdn.example.co.za/b.jpg", GalleryRules.bannerLink(" https://cdn.example.co.za/b.jpg "));
		assertNull(GalleryRules.bannerLink(""));
		assertEquals("http://localhost:18080/api/v1/media/banner/123e4567-e89b-12d3-a456-426614174000.jpg",
				GalleryRules.bannerLink("http://localhost:18080/api/v1/media/banner/123e4567-e89b-12d3-a456-426614174000.jpg"));
		assertThrows(ApiException.class, () -> GalleryRules.bannerLink("javascript:alert(1)"));
		assertThrows(ApiException.class, () -> GalleryRules.bannerLink("http://evil.example/x.jpg"));
	}
}
