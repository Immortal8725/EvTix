import 'package:flutter/material.dart';

import '../theme/brand.dart';

/// Shown on legal screens until the wording has been reviewed by a lawyer.
class LegalDraftNotice extends StatelessWidget {
  const LegalDraftNotice({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('legal-draft'),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        border: Border.all(color: EvtixColors.gold, width: 1.5),
        borderRadius: BorderRadius.circular(12),
        color: EvtixColors.gold.withValues(alpha: 0.08),
      ),
      child: const Text('Draft for legal review. This wording has not yet been checked by our lawyer and may change before launch.'),
    );
  }
}
