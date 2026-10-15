import 'package:flutter/material.dart';

import '../theme/brand.dart';
import 'legal_draft.dart';

/// Short version of the terms; the full draft is on azantix.co.za/terms.
class TermsScreen extends StatelessWidget {
  const TermsScreen({super.key});

  static const sections = <(String, String)>[
    ('Your account', 'You sign in with your South African number. Keep your phone, passcode and codes to yourself. Use your real name: gate staff check it. Roles are granted only by an Azantix administrator.'),
    ('Tickets', 'A ticket lets you into one event. The organiser runs the event and decides entry and age limits. Each QR code can be used once; a ticket let in at another gate first is refused. Resell or transfer only through Azantix.'),
    ('Payment', 'Prices are in rand, including VAT where it applies. The booking fee is shown before you pay. An order is confirmed only when the payment provider confirms it. We never store card details.'),
    ('Refunds', 'Each event shows its refund policy. If an event is cancelled you get the ticket price back to the way you paid, as the Consumer Protection Act requires.'),
    ('Photos', 'Upload only photos that are yours or that you may share. You keep ownership; Azantix may show them on the platform and in event promotion. Organisers and admins can remove photos.'),
    ('Messages', 'We send SMS codes to sign you in. WhatsApp messages are sent only if you opt in, and you can opt out in your profile.'),
    ('Fair use', 'No bots, scraping, or using someone else\'s account. We may suspend accounts that do.'),
    ('Closing your account', 'Ask for deletion from Account → Delete my account and data. Financial records are kept for tax law, without your name.'),
    ('Law', 'South African law applies. Nothing here limits your rights under the Consumer Protection Act.'),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Terms of use')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Kicker('Terms'),
          const SizedBox(height: 8),
          const Display('Terms of use', size: 36),
          const SizedBox(height: 12),
          const LegalDraftNotice(),
          for (final (h, p) in sections) ...[
            const SizedBox(height: 16),
            Display(h, size: 22),
            const SizedBox(height: 6),
            Text(p),
          ],
          const SizedBox(height: 16),
          Text('Full terms: azantix.co.za/terms', style: TextStyle(color: EvtixColors.paperMuted)),
        ],
      ),
    );
  }
}
