/// Which home the app shows after sign-in. The server enforces every permission; this only picks screens.
enum StaffMode { buyer, organiser, admin, superAdmin, crew, vendor, affiliate, ambassador }

StaffMode modeForRole(String? role) {
  switch ((role ?? '').toLowerCase()) {
    case 'super_admin':
      return StaffMode.superAdmin;
    case 'admin':
      return StaffMode.admin;
    case 'organizer':
    case 'organiser':
      return StaffMode.organiser;
    case 'crew':
      return StaffMode.crew;
    case 'vendor':
      return StaffMode.vendor;
    case 'affiliate':
      return StaffMode.affiliate;
    case 'ambassador':
      return StaffMode.ambassador;
    default:
      return StaffMode.buyer;
  }
}

String modeLabel(StaffMode mode) => switch (mode) {
      StaffMode.buyer => 'Explorer',
      StaffMode.organiser => 'Organiser',
      StaffMode.admin => 'Admin',
      StaffMode.superAdmin => 'Super admin',
      StaffMode.crew => 'Crew',
      StaffMode.vendor => 'Vendor',
      StaffMode.affiliate => 'Affiliate',
      StaffMode.ambassador => 'Ambassador',
    };

/// Web address for flows that stay on the website (event creation).
const webBase = String.fromEnvironment('WEB_URL', defaultValue: 'https://azantix.co.za');

num asNum(Object? v) => v is num ? v : num.tryParse('${v ?? ''}') ?? 0;

List<Map<String, dynamic>> rowsOf(Map<String, dynamic> data, String key) {
  final rows = data[key];
  if (rows is! List) return const [];
  return rows.whereType<Map>().map((r) => r.map((k, v) => MapEntry('$k', v))).toList();
}

/// Admin applications list. The API sends it under 'applications' (and 'organisers' for older clients).
List<Map<String, dynamic>> applicationRows(Map<String, dynamic> data) {
  final a = rowsOf(data, 'applications');
  return a.isNotEmpty ? a : rowsOf(data, 'organisers');
}
