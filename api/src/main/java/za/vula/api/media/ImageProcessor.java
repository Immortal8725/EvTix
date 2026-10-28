package za.vula.api.media;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import za.vula.api.common.ApiException;

/**
 * Validates an upload by its bytes (not the file name or the client's content type), applies the camera's EXIF
 * rotation, then re-encodes to a fresh JPEG. Re-encoding drops every metadata block, so EXIF and GPS never get stored.
 */
public final class ImageProcessor {
	public static final int MAX_BYTES = 10 * 1024 * 1024;
	public static final int MAX_PIXELS = 40_000_000;
	public static final int MIN_EDGE = 200;
	public static final int FULL_EDGE = 2048;
	public static final int THUMB_EDGE = 480;
	/** Event posters/banners: smaller limit and a web-sized long edge (1600 px covers retina hero banners). */
	public static final int POSTER_MAX_BYTES = 5 * 1024 * 1024;
	public static final int POSTER_EDGE = 1600;

	public record Processed(byte[] full, byte[] thumb, int width, int height) {}

	private ImageProcessor() {}

	public static String sniff(byte[] raw) {
		if (raw == null || raw.length < 12) return null;
		if ((raw[0] & 0xFF) == 0xFF && (raw[1] & 0xFF) == 0xD8 && (raw[2] & 0xFF) == 0xFF) return "jpeg";
		if ((raw[0] & 0xFF) == 0x89 && raw[1] == 'P' && raw[2] == 'N' && raw[3] == 'G') return "png";
		if (raw[0] == 'R' && raw[1] == 'I' && raw[2] == 'F' && raw[3] == 'F' && raw[8] == 'W' && raw[9] == 'E' && raw[10] == 'B' && raw[11] == 'P') return "webp";
		if (raw[4] == 'f' && raw[5] == 't' && raw[6] == 'y' && raw[7] == 'p') return "heic";
		return null;
	}

	public static Processed process(byte[] raw) {
		return process(raw, MAX_BYTES, FULL_EDGE, false);
	}

	/** Event posters: JPG, PNG or WebP, up to 5 MB, resized to a 1600 px long edge. */
	public static Processed processPoster(byte[] raw) {
		return process(raw, POSTER_MAX_BYTES, POSTER_EDGE, true);
	}

	static Processed process(byte[] raw, int maxBytes, int fullEdge, boolean allowWebp) {
		String kinds = allowWebp ? "JPG, PNG or WebP" : "JPG or PNG";
		if (raw == null || raw.length == 0) throw ApiException.bad("Choose a photo to upload");
		if (raw.length > maxBytes) throw ApiException.bad("Photos must be " + (maxBytes / (1024 * 1024)) + " MB or smaller");
		String type = sniff(raw);
		if ("heic".equals(type) || ("webp".equals(type) && !allowWebp)) {
			throw ApiException.bad("Please upload a " + kinds + " photo");
		}
		if (type == null) throw ApiException.bad("That file is not a " + kinds + " photo");
		BufferedImage src;
		try {
			src = ImageIO.read(new ByteArrayInputStream(raw));
		} catch (Exception ex) {
			src = null;
		}
		if (src == null) throw ApiException.bad("That photo could not be read");
		if ((long) src.getWidth() * src.getHeight() > MAX_PIXELS) throw ApiException.bad("That photo is too large");
		if (Math.max(src.getWidth(), src.getHeight()) < MIN_EDGE) throw ApiException.bad("That photo is too small. Use one at least 200 pixels wide.");
		BufferedImage upright = "jpeg".equals(type) ? rotate(src, orientation(raw)) : src;
		BufferedImage full = scale(upright, fullEdge);
		BufferedImage thumb = scale(upright, THUMB_EDGE);
		return new Processed(jpeg(full, 0.85f), jpeg(thumb, 0.8f), full.getWidth(), full.getHeight());
	}

	static BufferedImage scale(BufferedImage src, int maxEdge) {
		double s = Math.min(1d, maxEdge / (double) Math.max(src.getWidth(), src.getHeight()));
		int w = Math.max(1, (int) Math.round(src.getWidth() * s));
		int h = Math.max(1, (int) Math.round(src.getHeight() * s));
		BufferedImage out = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
		Graphics2D g = out.createGraphics();
		g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
		g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
		g.setColor(Color.WHITE);
		g.fillRect(0, 0, w, h);
		g.drawImage(src, 0, 0, w, h, null);
		g.dispose();
		return out;
	}

	static byte[] jpeg(BufferedImage img, float quality) {
		try {
			ImageWriter writer = ImageIO.getImageWritersByFormatName("jpg").next();
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			try (MemoryCacheImageOutputStream ios = new MemoryCacheImageOutputStream(out)) {
				writer.setOutput(ios);
				ImageWriteParam p = writer.getDefaultWriteParam();
				p.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
				p.setCompressionQuality(quality);
				writer.write(null, new IIOImage(img, null, null), p);
			} finally {
				writer.dispose();
			}
			return out.toByteArray();
		} catch (Exception ex) {
			throw ApiException.bad("That photo could not be saved");
		}
	}

	/** EXIF orientation (1-8) from a JPEG's APP1 block; 1 when absent or unreadable. */
	static int orientation(byte[] b) {
		try {
			int i = 2;
			while (i + 4 < b.length && (b[i] & 0xFF) == 0xFF) {
				int marker = b[i + 1] & 0xFF;
				int len = ((b[i + 2] & 0xFF) << 8) | (b[i + 3] & 0xFF);
				if (marker == 0xE1 && b[i + 4] == 'E' && b[i + 5] == 'x' && b[i + 6] == 'i' && b[i + 7] == 'f') {
					int t = i + 10;
					boolean le = b[t] == 'I';
					int ifd = t + u32(b, t + 4, le);
					int n = u16(b, ifd, le);
					for (int k = 0; k < n; k++) {
						int e = ifd + 2 + k * 12;
						if (u16(b, e, le) == 0x0112) {
							int v = u16(b, e + 8, le);
							return v >= 1 && v <= 8 ? v : 1;
						}
					}
					return 1;
				}
				if (marker == 0xDA) break;
				i += 2 + len;
			}
		} catch (RuntimeException ignored) {
		}
		return 1;
	}

	private static int u16(byte[] b, int o, boolean le) {
		return le ? (b[o] & 0xFF) | ((b[o + 1] & 0xFF) << 8) : ((b[o] & 0xFF) << 8) | (b[o + 1] & 0xFF);
	}

	private static int u32(byte[] b, int o, boolean le) {
		return le ? u16(b, o, true) | (u16(b, o + 2, true) << 16) : (u16(b, o, false) << 16) | u16(b, o + 2, false);
	}

	static BufferedImage rotate(BufferedImage src, int o) {
		if (o <= 1) return src;
		int w = src.getWidth(), h = src.getHeight();
		boolean swap = o >= 5;
		AffineTransform t;
		switch (o) {
			case 2 -> t = new AffineTransform(-1, 0, 0, 1, w, 0);
			case 3 -> t = new AffineTransform(-1, 0, 0, -1, w, h);
			case 4 -> t = new AffineTransform(1, 0, 0, -1, 0, h);
			case 5 -> t = new AffineTransform(0, 1, 1, 0, 0, 0);
			case 6 -> t = new AffineTransform(0, 1, -1, 0, h, 0);
			case 7 -> t = new AffineTransform(0, -1, -1, 0, h, w);
			case 8 -> t = new AffineTransform(0, -1, 1, 0, 0, w);
			default -> { return src; }
		}
		BufferedImage out = new BufferedImage(swap ? h : w, swap ? w : h, BufferedImage.TYPE_INT_RGB);
		Graphics2D g = out.createGraphics();
		g.drawImage(src, t, null);
		g.dispose();
		return out;
	}
}
