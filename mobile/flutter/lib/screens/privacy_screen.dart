import 'package:flutter/material.dart';

import '../logic/links.dart';
import '../theme/brand.dart';
import 'legal_draft.dart';

class PrivacyScreen extends StatelessWidget {
  const PrivacyScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Privacy')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: const [
          Kicker('POPIA'),
          SizedBox(height: 8),
          Display('Privacy notice', size: 36),
          SizedBox(height: 12),
          Text('Azantix processes personal information under South Africa’s Protection of Personal Information Act. You can read this without signing in.'),
          SizedBox(height: 12),
          LegalDraftNotice(),
          SizedBox(height: 16),
          Display('What we keep', size: 24),
          SizedBox(height: 8),
          Text('Your mobile number, and the name you choose to give us, so we can sign you in and deliver a ticket.'),
          SizedBox(height: 8),
          Text('Orders, tickets, and the payment reference a bank or card provider sends back.'),
          SizedBox(height: 8),
          Text('A campus email, only after you ask for a code at a university domain. The code expires and is not stored in the log. You remain a buyer.'),
          SizedBox(height: 8),
          Text('A city you type, and activities you choose, so we can show events in that city. City notices use that saved city. They are off until you turn them on. They do not read your GPS.'),
          SizedBox(height: 8),
          Text('If you allow it, your current location is read once in that visit to draw nearby events. It is not stored, it is not a trail, and it is not used to send notices. If you refuse, the map uses the city you saved.'),
          SizedBox(height: 8),
          Text('If you mark an event interested, we keep that choice so the map can show a count. The map does not show who those people are. A heat layer can be turned off.'),
          SizedBox(height: 8),
          Text('Whether you opted in to WhatsApp. That is a booking confirmation, one digest, or a single notice about one event. It is not sent unless you opted in.'),
          SizedBox(height: 16),
          Display('What we do not keep', size: 24),
          SizedBox(height: 8),
          Text('We do not store a trail of where you have been. A location you allow for the nearby map stays on that screen for the visit and is then discarded.'),
          SizedBox(height: 8),
          Text('We do not store or show one-time sign-in codes, or campus codes. A code is checked as a hash, then discarded. It expires after 5 minutes.'),
          SizedBox(height: 8),
          Text('We do not show staff phone numbers or a shared demo code on the sign-in screen.'),
          SizedBox(height: 16),
          Display('Deleting your data', size: 24),
          SizedBox(height: 8),
          Text('Ask from Account → Delete my account and data. A super admin handles it, normally within 30 days. We first check nothing is owed: upcoming tickets must be used, transferred or refunded, and organiser payouts settled.'),
          SizedBox(height: 8),
          Text('We then remove your name, number, email, ID number, passcode, campus details, follows, interests, photos you posted, and any crew, vendor or affiliate profile and bank details. Orders, payments and payouts are kept for tax law (normally five years) without your name. You may also complain to the Information Regulator.'),
          SizedBox(height: 16),
          Display('Payments', size: 24),
          SizedBox(height: 8),
          Text('If Peach, Paystack, or M-Pesa is not configured, the order stays unpaid. This app cannot mark an order paid. A free ticket is a claim, not a payment.'),
          SizedBox(height: 16),
          Text(supportEmailIsPlaceholder
              ? 'Questions: $supportEmail. That address is a placeholder until the mailbox is live.'
              : 'Questions: $supportEmail.'),
        ],
      ),
    );
  }
}
