import 'package:share_plus/share_plus.dart';

import 'story_card.dart';

Future<void> sharePlain(String text) {
  return Share.share(text);
}

Future<void> shareStory({
  required String title,
  required String whenLabel,
  required String venue,
  required String url,
  required String text,
}) async {
  final bytes = await storyPng(title: title, whenLabel: whenLabel, venue: venue, url: url);
  await Share.shareXFiles(
    [XFile.fromData(bytes, mimeType: 'image/png', name: 'azantix-story.png')],
    text: text,
  );
}
