import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  HEIC_PHOTO_MESSAGE,
  effectiveImageType,
  fileExtension,
  isHeicPhoto,
  photoDecodeError,
  photoFileProblem,
  sniffImageBytes,
  takePickedFile,
} from "../src/lib/photo-picker";

const src = (rel: string) => readFileSync(join(__dirname, "..", "..", "src", rel), "utf8");

test("Android camera File with empty MIME type and extensionless name passes photoFileProblem", () => {
  assert.equal(photoFileProblem({ type: "", name: "1000048291", size: 6_500_000 }), null);
  assert.equal(photoFileProblem({ type: "", name: "image", size: 4_000_000 }), null);
  assert.equal(photoFileProblem({ type: "", name: "", size: 4_000_000 }), null);
  assert.equal(photoFileProblem({ type: "application/octet-stream", name: "1000048291", size: 4_000_000 }), null);
  assert.equal(effectiveImageType({ type: "", name: "1000048291" }), "");
  assert.equal(fileExtension("1000048291"), "");
  assert.equal(fileExtension("IMG_0001.JPG"), "jpg");
});

test("explicit non-image files are still rejected", () => {
  assert.match(photoFileProblem({ type: "application/pdf", name: "a.pdf", size: 10 }) || "", /choose a photo/);
  assert.match(photoFileProblem({ type: "video/mp4", name: "clip.mp4", size: 10 }) || "", /choose a photo/);
  assert.match(photoFileProblem({ type: "text/plain", name: "notes.txt", size: 10 }) || "", /choose a photo/);
  assert.match(photoFileProblem({ type: "", name: "clip.mp4", size: 10 }) || "", /choose a photo/);
  assert.match(photoFileProblem({ type: "", name: "notes.pdf", size: 10 }) || "", /choose a photo/);
  assert.match(photoFileProblem({ type: "image/svg+xml", name: "a.svg", size: 10 }) || "", /choose a photo/);
  assert.match(photoFileProblem({ type: "", name: "1000048291", size: 0 }) || "", /empty/);
});

test("HEIC passes the pre-check and gets a clear message only when decoding fails", () => {
  assert.equal(photoFileProblem({ type: "image/heif", name: "IMG.HEIF", size: 3_000_000 }), null);
  assert.equal(photoFileProblem({ type: "", name: "IMG_1234.HEIC", size: 3_000_000 }), null);
  assert.equal(isHeicPhoto({ type: "", name: "IMG_1234.heic" }), true);
  assert.equal(photoDecodeError({ type: "image/heic", name: "IMG.HEIC" }), HEIC_PHOTO_MESSAGE);
  assert.match(photoDecodeError({ type: "", name: "1000048291" }), /could not be opened/);
});

test("sniffs JPEG, PNG, WebP, GIF and HEIC magic bytes", () => {
  assert.equal(sniffImageBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "jpeg");
  assert.equal(sniffImageBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "png");
  assert.equal(sniffImageBytes(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])), "webp");
  assert.equal(sniffImageBytes(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])), "gif");
  assert.equal(sniffImageBytes(new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63])), "heic");
  assert.equal(sniffImageBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46])), "");
});

test("takePickedFile reads the file before clearing the input on the next tick", async () => {
  const fake = { files: [{ name: "1000048291" }], value: "C:/fakepath/1000048291" } as unknown as HTMLInputElement;
  const file = takePickedFile(fake);
  assert.equal(file?.name, "1000048291");
  assert.equal(fake.value, "C:/fakepath/1000048291", "must not clear synchronously");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(fake.value, "");
});

test("preparePhoto decodes with createImageBitmap, caps at 1400 px and falls back safely", () => {
  const lib = src("lib/photo-picker.ts");
  assert.match(lib, /export async function preparePhoto/);
  assert.match(lib, /createImageBitmap\(file/);
  assert.match(lib, /new Image\(\)/);
  assert.match(lib, /scaledSize\(decoded\.width, decoded\.height\)/);
  assert.match(lib, /b\.close\(\)/);
  assert.match(lib, /URL\.revokeObjectURL/);
  assert.match(lib, /serverSafeOriginal/);
});

test("NewPostComposer, PhotoPicker and CreateStoryModal bind native labels to their photo inputs", () => {
  const composer = src("components/new-post-composer.tsx");
  assert.match(composer, /<FilePickLabel htmlFor=\{cameraId\}/);
  assert.match(composer, /<FilePickLabel htmlFor=\{galleryId\}/);
  assert.match(composer, /id=\{cameraId\}/);
  assert.match(composer, /id=\{galleryId\}/);
  assert.doesNotMatch(composer, /cameraRef\.current\?\.click\(\)/);
  assert.doesNotMatch(composer, /galleryRef\.current\?\.click\(\)/);
  assert.match(composer, /preparePhoto\(file\)/);
  assert.match(composer, /Preparing photo…/);

  const picker = src("components/photo-picker.tsx");
  assert.match(picker, /export function FilePickLabel/);
  assert.match(picker, /<label\s+htmlFor=\{disabled \? undefined : htmlFor\}/);
  assert.equal((picker.match(/<FilePickLabel/g) || []).length, 5);
  assert.match(picker, /htmlFor=\{cameraId\}/);
  assert.match(picker, /htmlFor=\{galleryId\}/);
  assert.doesNotMatch(picker, /camera\.current\?\.click\(\)/);
  assert.doesNotMatch(picker, /input\.current\?\.click\(\)/);
  assert.match(picker, /preparePhoto\(file\)/);

  const story = src("components/create-story-modal.tsx");
  assert.match(story, /preparePhoto\(file\)/);
  assert.match(story, /\.\.\.GALLERY_INPUT_ATTRS/);
  assert.match(story, /\.\.\.CAMERA_INPUT_ATTRS/);
  assert.doesNotMatch(story, /accept="image\/jpeg,image\/png/);
  assert.match(story, /<FilePickLabel[\s\S]*?htmlFor=\{galleryId\}/);
  assert.match(story, /<FilePickLabel[\s\S]*?htmlFor=\{cameraId\}/);
  assert.match(story, /TAKE_PHOTO_LABEL/);
  assert.doesNotMatch(story, /fileRef\.current\?\.click\(\)/);
  assert.match(story, /Preparing photo…/);
});

test("profile cover and avatar accept Android camera photos", () => {
  const profile = src("components/instagram-profile.tsx");
  assert.match(profile, /preparePhoto\(file\)/);
  assert.match(profile, /htmlFor=\{coverBusy \? undefined : coverInputId\}/);
  assert.match(profile, /takePickedFile\(e\.currentTarget\)/);
  const avatar = src("lib/social.ts");
  assert.doesNotMatch(avatar, /if \(!file\.type\.startsWith\("image\/"\)\)/);
  assert.match(src("components/profile-avatar.tsx"), /takePickedFile/);
  assert.match(src("components/social-ui.tsx"), /takePickedFile/);
});
