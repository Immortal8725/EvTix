import 'dart:math' as math;

import 'package:flutter/painting.dart';

import '../location/geo_fix.dart';
import '../theme/brand.dart';

const radiusKm = 25.0;
const mapActivities = ['soccer', 'drama', 'singing', 'dance', 'debate', 'choir'];

bool keepsTrail() => false;

bool notifiesFromLivePosition() => false;

bool namesPeople() => false;

double heatWeight(num interested) => 1 + math.max(0, interested.toDouble());

/// Gold → ember → deep ember → heat, matching the web ramp.
Color heatColor(num interested) {
  final weight = heatWeight(interested);
  if (weight >= 16) return EvtixColors.heatHot;
  if (weight >= 8) return EvtixColors.emberDeep;
  if (weight >= 3) return EvtixColors.ember;
  return EvtixColors.gold2;
}

bool sameCity(String? left, String? right) {
  if (left == null || right == null) return false;
  final a = left.trim();
  final b = right.trim();
  return a.isNotEmpty && a.toLowerCase() == b.toLowerCase();
}

bool knownActivity(String activity) => mapActivities.contains(activity.trim().toLowerCase());

bool activityMatches(String eventActivity, String affiliations) {
  if (!knownActivity(eventActivity) || affiliations.trim().isEmpty) return false;
  final wanted = eventActivity.trim().toLowerCase();
  return affiliations.split(',').any((part) => part.trim().toLowerCase() == wanted);
}

bool campusVisible(bool campusOnly, String campus, bool verified, String viewerCampus) {
  if (!campusOnly) return true;
  final eventCampus = campus.trim();
  return verified && eventCampus.isNotEmpty && eventCampus.toLowerCase() == viewerCampus.trim().toLowerCase();
}

enum Admission { free, paid, freeAndPaid }

Admission admissionOf(Iterable<num> prices) {
  final list = prices.toList();
  if (list.isEmpty) return Admission.paid;
  final min = list.reduce((a, b) => a < b ? a : b);
  final max = list.reduce((a, b) => a > b ? a : b);
  if (max == 0) return Admission.free;
  if (min == 0) return Admission.freeAndPaid;
  return Admission.paid;
}

String admissionLabel(Admission admission) {
  return switch (admission) {
    Admission.free => 'Free',
    Admission.freeAndPaid => 'Free and paid',
    Admission.paid => 'Paid',
  };
}

class MapEvent {
  const MapEvent({
    required this.id,
    required this.slug,
    required this.title,
    required this.city,
    required this.lat,
    required this.lng,
    required this.campusOnly,
    required this.campus,
    required this.activity,
    required this.venueName,
    required this.interestedCount,
    required this.interested,
    required this.admission,
    this.approximate = false,
    this.endsAt,
  });

  final String id;
  final String slug;
  final String title;
  final String city;
  final double? lat;
  final double? lng;
  final bool campusOnly;
  final String campus;
  final String activity;
  final String venueName;
  final int interestedCount;
  final bool interested;
  final Admission admission;

  /// True when lat/lng is the city centre (no venue point yet). Used for the heat layer only, never as a pin.
  final bool approximate;

  /// When the event ends. Null means unknown, so it is kept.
  final DateTime? endsAt;

  MapEvent atCityCentre(double newLat, double newLng) => MapEvent(
        id: id,
        slug: slug,
        title: title,
        city: city,
        lat: newLat,
        lng: newLng,
        campusOnly: campusOnly,
        campus: campus,
        activity: activity,
        venueName: venueName,
        interestedCount: interestedCount,
        interested: interested,
        admission: admission,
        approximate: true,
        endsAt: endsAt,
      );
}

bool showEvent(MapEvent event, {required bool verified, required String viewerCampus, required String affiliations}) {
  if (!campusVisible(event.campusOnly, event.campus, verified, viewerCampus)) return false;
  if (!event.campusOnly) return true;
  if (event.activity.trim().isEmpty) return true;
  return activityMatches(event.activity, affiliations);
}

double kmBetween(double lat1, double lng1, double lat2, double lng2) {
  const r = 6371.0;
  final dLat = (lat2 - lat1) * math.pi / 180;
  final dLng = (lng2 - lng1) * math.pi / 180;
  final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
      math.cos(lat1 * math.pi / 180) * math.cos(lat2 * math.pi / 180) * math.sin(dLng / 2) * math.sin(dLng / 2);
  return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a));
}

List<MapEvent> visiblePins({
  required List<MapEvent> events,
  required bool here,
  double? hereLat,
  double? hereLng,
  required String savedCity,
  required bool verified,
  required String viewerCampus,
  required String affiliations,
  DateTime? now,
}) {
  return events.where((event) {
    if (event.lat == null || event.lng == null) return false;
    if (now != null && event.endsAt != null && event.endsAt!.isBefore(now)) return false;
    if (!showEvent(event, verified: verified, viewerCampus: viewerCampus, affiliations: affiliations)) return false;
    if (here && hereLat != null && hereLng != null) {
      return kmBetween(hereLat, hereLng, event.lat!, event.lng!) <= radiusKm;
    }
    return sameCity(savedCity, event.city);
  }).toList();
}

/// The whole of South Africa for the "All locations" view.
const saCentre = GeoFix(-28.9, 24.7);
const saZoom = 5;

/// Below this zoom the all-locations map shows heat only. Venue pins appear when you zoom in.
const pinZoom = 9;

bool insideSouthAfrica(double lat, double lng) => lat >= -35.2 && lat <= -21.9 && lng >= 16.3 && lng <= 33.1;

const _knownCities = <String, GeoFix>{
  'johannesburg': GeoFix(-26.2041, 28.0473),
  'pretoria': GeoFix(-25.7479, 28.2293),
  'cape town': GeoFix(-33.9249, 18.4241),
  'durban': GeoFix(-29.8587, 31.0218),
  'soweto': GeoFix(-26.2678, 27.8585),
  'alexandra': GeoFix(-26.1036, 28.0969),
  'sandton': GeoFix(-26.1076, 28.0567),
  'centurion': GeoFix(-25.8603, 28.1894),
  'midrand': GeoFix(-25.9992, 28.1263),
  'soshanguve': GeoFix(-25.5195, 28.0993),
  'gqeberha': GeoFix(-33.9608, 25.6022),
  'east london': GeoFix(-33.0153, 27.9116),
  'bloemfontein': GeoFix(-29.0852, 26.1596),
  'pietermaritzburg': GeoFix(-29.6006, 30.3794),
  'polokwane': GeoFix(-23.9045, 29.4689),
  'mbombela': GeoFix(-25.4753, 30.9694),
  'kimberley': GeoFix(-28.7282, 24.7499),
  'stellenbosch': GeoFix(-33.9321, 18.8602),
  'rustenburg': GeoFix(-25.6676, 27.2421),
  'potchefstroom': GeoFix(-26.7145, 27.0970),
};
const _cityAlias = {'tshwane': 'pretoria', 'joburg': 'johannesburg', 'jozi': 'johannesburg', 'port elizabeth': 'gqeberha', 'nelspruit': 'mbombela'};

/// The centre of a known South African city, or null. An unknown city is never guessed.
GeoFix? knownCityCenter(String? city) {
  final key = (city ?? '').trim().toLowerCase();
  return _knownCities[_cityAlias[key] ?? key];
}

/// Every upcoming event in the country. An event with no venue point sits at its city centre for the heat
/// layer only (approximate = true). One in an unknown city, or with no point, is left off.
List<MapEvent> allLocationPins({
  required List<MapEvent> events,
  required DateTime now,
  required bool verified,
  required String viewerCampus,
  required String affiliations,
}) {
  final out = <MapEvent>[];
  for (final event in events) {
    if (!showEvent(event, verified: verified, viewerCampus: viewerCampus, affiliations: affiliations)) continue;
    final ends = event.endsAt;
    if (ends != null && ends.isBefore(now)) continue;
    final lat = event.lat;
    final lng = event.lng;
    if (lat != null && lng != null && !(lat == 0 && lng == 0) && insideSouthAfrica(lat, lng)) {
      out.add(event);
      continue;
    }
    final centre = knownCityCenter(event.city);
    if (centre != null) out.add(event.atCityCentre(centre.lat, centre.lng));
  }
  return out;
}

/// "288 upcoming events. 200 at the venue, 88 at the city centre (heat only)."
String coverageLine(List<MapEvent> pins) {
  final approx = pins.where((event) => event.approximate).length;
  final exact = pins.length - approx;
  final noun = pins.length == 1 ? 'event' : 'events';
  return '${pins.length} upcoming $noun. $exact at the venue, $approx at the city centre (heat only).';
}

GeoFix cityCenter(String? city) {
  switch ((city ?? '').trim().toLowerCase()) {
    case 'cape town':
      return const GeoFix(-33.9249, 18.4241);
    case 'durban':
      return const GeoFix(-29.8587, 31.0218);
    case 'soweto':
      return const GeoFix(-26.2678, 27.8585);
    case 'pretoria':
      return const GeoFix(-25.7479, 28.2293);
    case 'lagos':
      return const GeoFix(6.5244, 3.3792);
    case 'nairobi':
      return const GeoFix(-1.2921, 36.8219);
    case 'alexandra':
      return const GeoFix(-26.1036, 28.0969);
    default:
      return const GeoFix(-26.2041, 28.0473);
  }
}

class WorldXY {
  const WorldXY(this.x, this.y);
  final double x;
  final double y;
}

WorldXY project(double lat, double lng, int zoom) {
  final n = math.pow(2, zoom).toDouble();
  final x = (lng + 180) / 360 * n;
  final latRad = lat * math.pi / 180;
  final y = (1 - math.log(math.tan(latRad) + 1 / math.cos(latRad)) / math.pi) / 2 * n;
  return WorldXY(x, y);
}

GeoFix unproject(WorldXY point, int zoom) {
  final n = math.pow(2, zoom).toDouble();
  final lng = point.x / n * 360 - 180;
  final mercator = math.pi * (1 - 2 * point.y / n);
  final latRad = math.atan((math.exp(mercator) - math.exp(-mercator)) / 2);
  return GeoFix(latRad * 180 / math.pi, lng);
}
