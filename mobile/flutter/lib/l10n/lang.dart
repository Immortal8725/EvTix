import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'gen/app_localizations.dart';

export 'gen/app_localizations.dart';

/// The buyer's language. zu, xh, st and af are MACHINE-DRAFTED and need review by a native speaker.
/// Material's own chrome stays in English, because Flutter ships no Material strings for xh or st.
/// Only our own strings switch language.
class LangController extends ValueNotifier<String> {
  LangController([super.value = 'en']);
  static const codes = ['en', 'zu', 'xh', 'st', 'af'];
  static const names = {'en': 'English', 'zu': 'isiZulu', 'xh': 'isiXhosa', 'st': 'Sesotho', 'af': 'Afrikaans'};
  static const drafted = {'zu', 'xh', 'st', 'af'};
  static const _key = 'azantix_lang';

  Future<void> restore() async {
    final saved = (await SharedPreferences.getInstance()).getString(_key);
    if (saved != null && codes.contains(saved)) value = saved;
  }

  Future<void> set(String code) async {
    if (!codes.contains(code)) return;
    value = code;
    await (await SharedPreferences.getInstance()).setString(_key, code);
  }
}

class LangScope extends InheritedNotifier<LangController> {
  const LangScope({super.key, required LangController controller, required super.child}) : super(notifier: controller);
  static LangController? maybeOf(BuildContext c) => c.dependOnInheritedWidgetOfExactType<LangScope>()?.notifier;
}

extension Tr on BuildContext {
  /// Our strings in the chosen language. Falls back to English when no LangScope is above (e.g. in tests).
  AppLocalizations get tr => lookupAppLocalizations(Locale(LangScope.maybeOf(this)?.value ?? 'en'));
}

class LanguagePicker extends StatelessWidget {
  const LanguagePicker({super.key});
  @override
  Widget build(BuildContext context) {
    final lang = LangScope.maybeOf(context);
    if (lang == null) return const SizedBox.shrink();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [
        Text(context.tr.langLabel),
        const SizedBox(width: 12),
        DropdownButton<String>(
          key: const Key('language-picker'),
          value: lang.value,
          items: [for (final c in LangController.codes) DropdownMenuItem(value: c, child: Text(LangController.names[c]!))],
          onChanged: (c) => c == null ? null : lang.set(c),
        ),
      ]),
      if (LangController.drafted.contains(lang.value)) Text(context.tr.langDraft, style: const TextStyle(fontSize: 12)),
    ]);
  }
}
