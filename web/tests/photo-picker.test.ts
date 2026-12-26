import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canUploadAsIs,
  effectiveImageType,
  imageLinkOk,
  isPastedLink,
  jpegName,
  MAX_SOURCE_BYTES,
  PHOTO_MAX_EDGE,
  PHOTO_UPLOAD_PATH,
  photoFileProblem,
  scaledSize,
} from "../src/lib/photo-picker";

test("photo picker uploads to the member upload route", () => {
  assert.equal(PHOTO_UPLOAD_PATH, "/api/v1/uploads/image");
  assert.equal(PHOTO_MAX_EDGE, 1400);
});

test("accepts JPG, PNG, WebP and GIF from the gallery or files", () => {
  for (const type of ["image/jpeg", "image/png", "image/webp", "image/gif"]) {
    assert.equal(photoFileProblem({ type, name: "x", size: 2_000_000 }), null, type);
  }
});

test("falls back to the extension when Android sends no MIME type", () => {
  assert.equal(effectiveImageType({ type: "", name: "IMG_0042.JPG" }), "image/jpeg");
  assert.equal(photoFileProblem({ type: "", name: "menu.webp", size: 1000 }), null);
  assert.match(photoFileProblem({ type: "", name: "notes.pdf", size: 1000 }) || "", /JPG, PNG, WebP or GIF/);
});

test("rejects non-images, HEIC and very large files with a clear message", () => {
  assert.equal(photoFileProblem(null), "Choose a photo from your gallery or files");
  assert.match(photoFileProblem({ type: "application/pdf", name: "a.pdf", size: 10 }) || "", /choose a photo/);
  assert.match(photoFileProblem({ type: "image/svg+xml", name: "a.svg", size: 10 }) || "", /choose a photo/);
  // HEIC is allowed through so browsers that can decode it (Safari) get it transcoded to JPEG by preparePhoto.
  assert.equal(photoFileProblem({ type: "image/heic", name: "IMG.HEIC", size: 10 }), null);
  assert.match(photoFileProblem({ type: "image/jpeg", name: "big.jpg", size: MAX_SOURCE_BYTES + 1 }) || "", /30 MB/);
  // Big phone photos under 30 MB are fine: the browser compresses them before upload.
  assert.equal(photoFileProblem({ type: "image/jpeg", name: "phone.jpg", size: 12 * 1024 * 1024 }), null);
});

test("scales down to 1400 px on the longest edge and never enlarges", () => {
  assert.deepEqual(scaledSize(4032, 3024), { width: 1400, height: 1050 });
  assert.deepEqual(scaledSize(3024, 4032), { width: 1050, height: 1400 });
  assert.deepEqual(scaledSize(800, 600), { width: 800, height: 600 });
});

test("small web-sized JPG/PNG/WebP upload untouched, GIF and big photos are compressed", () => {
  assert.equal(canUploadAsIs({ type: "image/png", size: 200_000 }, 800, 800), true);
  assert.equal(canUploadAsIs({ type: "image/png", size: 200_000 }, 2000, 800), false);
  assert.equal(canUploadAsIs({ type: "image/jpeg", size: 4_000_000 }, 1200, 800), false);
  assert.equal(canUploadAsIs({ type: "image/gif", size: 100_000 }, 400, 400), false);
});

test("compressed uploads get a safe .jpg name", () => {
  assert.equal(jpegName("My Menu Photo.PNG"), "My-Menu-Photo.jpg");
  assert.equal(jpegName(undefined), "photo.jpg");
});

test("pasted links must be https or an uploaded Azantix photo", () => {
  assert.equal(imageLinkOk(""), true);
  assert.equal(imageLinkOk("https://cdn.example.co.za/food.jpg"), true);
  assert.equal(imageLinkOk("/api/v1/media/post/123e4567-e89b-12d3-a456-426614174000.jpg"), true);
  assert.equal(imageLinkOk("http://example.co.za/food.jpg"), false);
  assert.equal(imageLinkOk("javascript:alert(1)"), false);
});

test("preview helpers tell uploaded photos from pasted links", () => {
  assert.equal(isPastedLink("https://cdn.example.co.za/food.jpg"), true);
  assert.equal(isPastedLink("/api/v1/media/post/123e4567-e89b-12d3-a456-426614174000.jpg"), false);
  assert.equal(isPastedLink("https://abc.supabase.co/storage/v1/object/public/media/post/x.jpg"), false);
  assert.equal(isPastedLink(""), false);
});

test("camera input opens the rear camera and accepts images", async () => {
  const { CAMERA_INPUT_ATTRS, GALLERY_INPUT_ATTRS, TAKE_PHOTO_LABEL, CHOOSE_PHOTO_LABEL } = await import("../src/lib/photo-picker");
  assert.equal(CAMERA_INPUT_ATTRS.type, "file");
  assert.equal(CAMERA_INPUT_ATTRS.accept, "image/*");
  assert.equal(CAMERA_INPUT_ATTRS.capture, "environment");
  assert.equal(GALLERY_INPUT_ATTRS.accept, "image/*");
  assert.equal("capture" in GALLERY_INPUT_ATTRS, false, "gallery picker must not force the camera");
  assert.equal(TAKE_PHOTO_LABEL, "Take photo");
  assert.equal(CHOOSE_PHOTO_LABEL, "Choose photo");
});

test("PhotoPicker renders Choose photo and Take photo with separate hidden inputs", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const src = readFileSync(join(__dirname, "..", "..", "src", "components", "photo-picker.tsx"), "utf8");
  assert.match(src, /data-testid="choose-photo"/);
  assert.match(src, /data-testid="take-photo"/);
  assert.match(src, /data-testid="photo-file-input"/);
  assert.match(src, /data-testid="photo-camera-input"/);
  assert.match(src, /capture=\{CAMERA_INPUT_ATTRS\.capture\}/);
  assert.match(src, /<Camera /);
  // Both inputs feed the same compress + upload flow.
  const handlers = src.match(/onChange=\{\(e\) => void pick\(takePickedFile\(e\.currentTarget\)\)\}/g) || [];
  assert.equal(handlers.length, 2);
  // A chosen photo can be changed from the gallery, retaken with the camera, or removed.
  assert.match(src, /data-testid="retake-photo"/);
  assert.match(src, />\s*Remove\s*</);
});
