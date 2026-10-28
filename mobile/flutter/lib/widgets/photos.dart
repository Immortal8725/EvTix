import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

/// A photo the user picked on the phone, ready to upload.
class PickedPhoto {
  const PickedPhoto(this.bytes, this.name);
  final Uint8List bytes;
  final String name;
}

const maxPhotoBytes = 10 * 1024 * 1024;

/// Client-side check that mirrors the API. The server re-checks the bytes, re-encodes and strips EXIF/GPS.
String? photoProblem(PickedPhoto? p) {
  if (p == null || p.bytes.isEmpty) return 'Choose a photo to upload';
  if (p.bytes.length > maxPhotoBytes) return 'Photos must be 10 MB or smaller';
  final b = p.bytes;
  final jpeg = b.length > 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF;
  final png = b.length > 4 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47;
  if (!jpeg && !png) return 'Please upload a JPG or PNG photo';
  return null;
}

const maxPosterBytes = 5 * 1024 * 1024;

/// Event posters: same checks with the API's 5 MB poster limit. WebP is fine too (the picker usually hands back JPEG).
String? posterProblem(PickedPhoto? p) {
  if (p == null || p.bytes.isEmpty) return 'Choose a poster to upload';
  if (p.bytes.length > maxPosterBytes) return 'Posters must be 5 MB or smaller';
  final b = p.bytes;
  final jpeg = b.length > 3 && b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF;
  final png = b.length > 4 && b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47;
  final webp = b.length > 11 && b[0] == 0x52 && b[1] == 0x49 && b[2] == 0x46 && b[3] == 0x46 && b[8] == 0x57 && b[9] == 0x45 && b[10] == 0x42 && b[11] == 0x50;
  if (!jpeg && !png && !webp) return 'Please upload a JPG, PNG or WebP image';
  return null;
}

typedef PhotoPicker = Future<PickedPhoto?> Function({bool camera});

/// Swappable in tests. imageQuality makes the plugin hand back a JPEG (HEIC photos are converted on the phone).
PhotoPicker pickPhoto = ({bool camera = false}) async {
  final f = await ImagePicker().pickImage(
    source: camera ? ImageSource.camera : ImageSource.gallery,
    maxWidth: 2400,
    maxHeight: 2400,
    imageQuality: 88,
  );
  if (f == null) return null;
  return PickedPhoto(await f.readAsBytes(), f.name);
};

/// Swappable in tests so screenshots can show sample photos without the network.
ImageProvider Function(String url) netImage = (url) => NetworkImage(url);
