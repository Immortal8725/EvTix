package za.vula.api.eventphoto;

import java.io.ByteArrayInputStream;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import za.vula.api.common.ApiException;
import za.vula.api.media.ImageProcessor;

final class EventPhotoImage {
    private EventPhotoImage() {}

    static byte[] reencode(byte[] input) {
        if (input == null || input.length == 0 || input.length > EventPhotoRules.MAX_INPUT) {
            throw ApiException.bad("Choose a JPG or PNG photo up to 2 MB");
        }
        String format = ImageProcessor.sniff(input);
        if (!"jpeg".equals(format) && !"png".equals(format)) throw ApiException.bad("Use a JPG or PNG photo");
        try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(input))) {
            var readers = ImageIO.getImageReaders(stream);
            if (!readers.hasNext()) throw ApiException.bad("That photo could not be read");
            var reader = readers.next();
            try {
                // Inspect dimensions without decoding; block small compressed files with huge dimensions.
                reader.setInput(stream, true, true);
                int w = reader.getWidth(0), h = reader.getHeight(0);
                if (w <= 0 || h <= 0 || (long) w * h > EventPhotoRules.MAX_PIXELS) {
                    throw ApiException.bad("That photo is too large. Resize it and try again");
                }
            } finally {
                reader.dispose();
            }
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw ApiException.bad("That photo could not be read");
        }
        // The standard encoder writes an entirely new JPEG, without EXIF, GPS or original filename.
        byte[] photo = ImageProcessor.processPoster(input).full();
        if (photo.length > EventPhotoRules.MAX_OUTPUT) throw ApiException.bad("Resize that photo and try again");
        return photo;
    }
}
