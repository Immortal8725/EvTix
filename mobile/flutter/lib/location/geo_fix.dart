/// A single position for this visit. It is not a trail and it is not saved.
class GeoFix {
  const GeoFix(this.lat, this.lng);

  final double lat;
  final double lng;
}

typedef LocationReader = Future<GeoFix?> Function();
