package za.vula.api.phoneless;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import com.lowagie.text.Chunk;
import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.Image;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.pdf.PdfWriter;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.List;
import java.util.Map;

/** Printable A4 tickets: one per page, static single-use QR, door code fallback printed under it. */
public final class TicketPdf {
	private TicketPdf() {}

	public record Page(String eventTitle, String when, String venue, String ticketType, String holder, String reference,
			String seat, String qrToken) {}

	public static byte[] render(List<Page> pages) {
		try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			Document doc = new Document(PageSize.A4, 48, 48, 56, 48);
			PdfWriter.getInstance(doc, out);
			doc.addTitle("Azantix tickets");
			doc.open();
			Font h1 = new Font(Font.HELVETICA, 22, Font.BOLD);
			Font body = new Font(Font.HELVETICA, 12);
			Font small = new Font(Font.HELVETICA, 9);
			Image brand = brandIcon();
			boolean first = true;
			for (Page p : pages) {
				if (!first) doc.newPage();
				first = false;
				Paragraph brandLine = new Paragraph("AZANTIX TICKET", small);
				if (brand != null) {
					brandLine = new Paragraph(20);
					brandLine.add(new Chunk(brand, 0, -4));
					brandLine.add(new Chunk("  AZANTIX TICKET", small));
				}
				doc.add(brandLine);
				doc.add(new Paragraph(p.eventTitle(), h1));
				doc.add(new Paragraph(p.when() + (p.venue() == null ? "" : " · " + p.venue()), body));
				doc.add(new Paragraph(" "));
				Image qr = Image.getInstance(qrPng(p.qrToken(), 600));
				qr.scaleAbsolute(300, 300);
				qr.setAlignment(Element.ALIGN_CENTER);
				doc.add(qr);
				Paragraph ref = new Paragraph("Ref " + p.reference(), new Font(Font.COURIER, 16, Font.BOLD));
				ref.setAlignment(Element.ALIGN_CENTER);
				doc.add(ref);
				doc.add(new Paragraph(" "));
				doc.add(new Paragraph("Ticket: " + p.ticketType(), body));
				doc.add(new Paragraph("Name: " + (p.holder() == null ? "Guest" : p.holder()), body));
				if (p.seat() != null && !p.seat().isBlank()) doc.add(new Paragraph("Seat: " + p.seat(), body));
				doc.add(new Paragraph(" "));
				doc.add(new Paragraph("This printed ticket lets one person in once. The QR is locked the moment it is scanned, "
						+ "so keep it private and do not share photos of it. Bring an ID that matches the name.", small));
			}
			doc.close();
			return out.toByteArray();
		} catch (Exception e) {
			throw new IllegalStateException("Could not build the ticket PDF", e);
		}
	}

	/** Decorative only: use the original text header if the bundled image cannot load. */
	private static Image brandIcon() {
		try (InputStream in = TicketPdf.class.getResourceAsStream("/branding/azantix-ticket-mark.png")) {
			if (in == null) return null;
			Image icon = Image.getInstance(in.readAllBytes());
			icon.scaleAbsolute(17, 17);
			return icon;
		} catch (Exception ignored) {
			return null;
		}
	}

	static byte[] qrPng(String data, int size) throws Exception {
		BitMatrix m = new QRCodeWriter().encode(data, BarcodeFormat.QR_CODE, size, size,
				Map.of(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M, EncodeHintType.MARGIN, 2));
		ByteArrayOutputStream png = new ByteArrayOutputStream();
		MatrixToImageWriter.writeToStream(m, "PNG", png);
		return png.toByteArray();
	}
}
