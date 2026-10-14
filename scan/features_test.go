package main

import (
	"testing"
	"time"
)

func TestEmbedRestrictedToListedSites(t *testing.T) {
	listed := []string{"https://theatre.example", "https://www.stadium.co.za/tickets"}
	if !embedAllowed("https://theatre.example/", listed) {
		t.Fatal("listed origin should embed")
	}
	if !embedAllowed("https://WWW.stadium.co.za/path", listed) {
		t.Fatal("same host should embed")
	}
	if embedAllowed("https://evil.example", listed) {
		t.Fatal("unlisted origin must be refused")
	}
	if embedAllowed("", listed) {
		t.Fatal("missing origin must be refused")
	}
	if embedAllowed("https://theatre.example", nil) {
		t.Fatal("an empty allow list embeds nowhere")
	}
}

func TestQueueLetsPeopleInByBatch(t *testing.T) {
	start := time.Date(2026, 10, 5, 18, 0, 0, 0, time.UTC)
	waiting := []string{"a", "b", "c", "d", "e"}
	if batchesDue(start, start.Add(-time.Second), 60) != 0 {
		t.Fatal("queue must stay shut before the start")
	}
	if got := admitQueue(waiting, 2, batchesDue(start, start, 60), 0); len(got) != 2 || got[0] != "a" || got[1] != "b" {
		t.Fatalf("first batch = %v", got)
	}
	if got := admitQueue([]string{"c", "d", "e"}, 2, batchesDue(start, start.Add(30*time.Second), 60), 2); len(got) != 0 {
		t.Fatalf("no extra seats before the next batch, got %v", got)
	}
	if got := admitQueue([]string{"c", "d", "e"}, 2, batchesDue(start, start.Add(60*time.Second), 60), 2); len(got) != 2 || got[0] != "c" || got[1] != "d" {
		t.Fatalf("second batch = %v", got)
	}
	if got := admitQueue([]string{"e"}, 2, batchesDue(start, start.Add(120*time.Second), 60), 4); len(got) != 1 || got[0] != "e" {
		t.Fatalf("last person = %v", got)
	}
	if canCheckout(true, "waiting") {
		t.Fatal("waiting buyers cannot check out")
	}
	if !canCheckout(true, "admitted") || !canCheckout(false, "waiting") {
		t.Fatal("admitted buyers, and events without a queue, can check out")
	}
}

func TestSealedCodeRejectedBeforeUnseal(t *testing.T) {
	doors := time.Date(2026, 10, 6, 18, 0, 0, 0, time.UTC)
	hours := 24
	unseals := effectiveUnseal(nil, doors, &hours)
	if unseals == nil || !unseals.Equal(doors.Add(-24*time.Hour)) {
		t.Fatalf("unseal = %v", unseals)
	}
	if msg, no := sealedRejected(unseals, doors.Add(-25*time.Hour)); !no || msg == "" {
		t.Fatal("sealed code must be rejected")
	}
	if _, no := sealedRejected(unseals, doors.Add(-24*time.Hour)); no {
		t.Fatal("code is live once the seal lifts")
	}
	if _, no := sealedRejected(nil, doors); no {
		t.Fatal("events without a seal stay scannable")
	}
}

func TestOldResaleCodeRejected(t *testing.T) {
	if msg, no := resaleRejected("transferred", "old-seed", "new-seed", true); !no || msg == "" {
		t.Fatal("old resale code must be rejected")
	}
	if _, no := resaleRejected("valid", "old-seed", "new-seed", true); !no {
		t.Fatal("a revoked seed must be rejected even if status was not updated")
	}
	if _, no := resaleRejected("valid", "new-seed", "new-seed", false); no {
		t.Fatal("the buyer's new code is valid")
	}
}

func TestSeatCannotBeDoubleSold(t *testing.T) {
	now := time.Date(2026, 10, 5, 12, 0, 0, 0, time.UTC)
	if _, ok := claimSeat("available", nil, now); !ok {
		t.Fatal("an open seat can be held")
	}
	exp := now.Add(10 * time.Minute)
	if _, ok := claimSeat("held", &exp, now.Add(time.Minute)); ok {
		t.Fatal("a live hold cannot be sold again")
	}
	if _, ok := claimSeat("sold", nil, now.Add(time.Hour)); ok {
		t.Fatal("a sold seat cannot be sold again")
	}
	if _, ok := claimSeat("held", &exp, exp); !ok {
		t.Fatal("an expired hold can be taken")
	}
}

func TestDoorTillRefusedForNonStaff(t *testing.T) {
	for _, role := range []string{"", "buyer", "admin", "organizer", "organiser", "vendor"} {
		if doorTillAllowed(role) {
			t.Fatalf("role %q must not use the door till", role)
		}
	}
	for _, role := range []string{"staff", "scanner", "supervisor", "Scanner"} {
		if !doorTillAllowed(role) {
			t.Fatalf("role %q should use the door till", role)
		}
	}
}

func TestWrongSeedIsInvalidNotResale(t *testing.T) {
	msg, no := resaleRejected("valid", "forged-seed", "real-seed", false)
	if !no || msg != invalidCodeMessage {
		t.Fatalf("want invalid-signature reason, got %q", msg)
	}
}
