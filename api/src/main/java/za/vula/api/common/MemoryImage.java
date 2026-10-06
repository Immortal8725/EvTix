package za.vula.api.common;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.Base64;
import javax.imageio.ImageIO;

/** Re-encode uploads so EXIF and GPS never land in the memory box. */
public final class MemoryImage {
	private static final int MAX_EDGE = 1600;

	private MemoryImage() {}

	public static byte[] fromBase64(String encoded) {
		if (encoded == null || encoded.isBlank()) {
			throw ApiException.bad("Choose a photo from your camera roll");
		}
		String payload = encoded.trim();
		int comma = payload.indexOf(',');
		if (payload.startsWith("data:") && comma > 0) {
			payload = payload.substring(comma + 1);
		}
		byte[] raw;
		try {
			raw = Base64.getDecoder().decode(payload);
		} catch (IllegalArgumentException ex) {
			throw ApiException.bad("That photo could not be read");
		}
		return jpeg(raw);
	}

	public static byte[] jpeg(byte[] raw) {
		if (raw == null || raw.length == 0) {
			throw ApiException.bad("Choose a photo from your camera roll");
		}
		if (raw.length > MemoryRules.MAX_BYTES) {
			throw ApiException.bad("Photos must be under 1.5 MB");
		}
		try {
			BufferedImage source = ImageIO.read(new ByteArrayInputStream(raw));
			if (source == null) {
				throw ApiException.bad("That file is not a photo");
			}
			int width = source.getWidth();
			int height = source.getHeight();
			double scale = Math.min(1d, MAX_EDGE / (double) Math.max(width, height));
			int w = Math.max(1, (int) Math.round(width * scale));
			int h = Math.max(1, (int) Math.round(height * scale));
			BufferedImage rgb = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
			Graphics2D g = rgb.createGraphics();
			g.setColor(Color.BLACK);
			g.fillRect(0, 0, w, h);
			g.drawImage(source, 0, 0, w, h, null);
			g.dispose();
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			if (!ImageIO.write(rgb, "jpg", out)) {
				throw ApiException.bad("That photo could not be saved");
			}
			return out.toByteArray();
		} catch (ApiException ex) {
			throw ex;
		} catch (Exception ex) {
			throw ApiException.bad("That photo could not be saved");
		}
	}
}
