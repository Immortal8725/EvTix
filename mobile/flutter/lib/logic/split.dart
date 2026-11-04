/// Plain wording for where a split stands after its deadline.
String splitPhaseNote(String phase) => switch (phase) {
      'settling' => 'The deadline has passed. Unpaid seats are about to go to your circle.',
      'circle' => 'The deadline has passed. Unpaid seats are open to your circle for a short while, then go back on sale.',
      'closed' => 'This split is settled. Unclaimed seats are back on sale.',
      'expired' => 'Nobody paid before the deadline, so the held seats are back on sale.',
      _ => '',
    };

String splitSeatLabel(String status) => switch (status) {
      'paid' || 'claimed' => 'Paid',
      'circle' => 'Open to your circle',
      'released' => 'Back on sale',
      _ => 'Waiting to pay',
    };
