/// Rewards, friends going and data saver logic for the buyer app. Mirrors the API's RewardRules.
const attendPoints = 50;
const referralPoints = 100;

String rewardTier(int total) {
  if (total >= 1000) return 'Legend';
  if (total >= 500) return 'Regular';
  if (total >= 150) return 'Jol-goer';
  return 'Newbie';
}

int pointsToNext(int total) {
  for (final t in const [150, 500, 1000]) {
    if (total < t) return t - total;
  }
  return 0;
}

String friendsLine(List<String> names) {
  if (names.isEmpty) return '';
  if (names.length == 1) return '${names[0]} is going';
  if (names.length == 2) return '${names[0]} and ${names[1]} are going';
  final rest = names.length - 2;
  return '${names[0]}, ${names[1]} and $rest other${rest > 1 ? 's' : ''} you know are going';
}

/// Data saver hides banners and autoplay; the ticket QR always shows.
bool showImage({required bool dataSaver, bool essential = false}) => essential || !dataSaver;
