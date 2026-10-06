import 'package:flutter/widgets.dart';

import 'api/evtix_api.dart';
import 'location/geo_fix.dart';
import 'session/session.dart';
import 'theme/choice.dart';

typedef UrlOpener = Future<bool> Function(Uri uri);

class EvtixScope extends InheritedWidget {
  EvtixScope({
    super.key,
    required this.api,
    required this.session,
    required this.readLocation,
    required this.openUrl,
    ThemeChoice? theme,
    required super.child,
  }) : theme = theme ?? ThemeChoice(MemoryThemeStore());

  final EvtixApi api;
  final Session session;
  final LocationReader readLocation;
  final UrlOpener openUrl;
  final ThemeChoice theme;

  static EvtixScope of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<EvtixScope>();
    assert(scope != null, 'EvtixScope missing');
    return scope!;
  }

  @override
  bool updateShouldNotify(EvtixScope oldWidget) =>
      api != oldWidget.api || session != oldWidget.session || theme.value != oldWidget.theme.value;
}
