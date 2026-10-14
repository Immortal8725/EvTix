package main

import (
	"strings"
	"testing"
	"time"
)

const (
	testMaster = "azantix-test-master-secret-0123456789"
	testEvent  = "11111111-1111-4111-8111-111111111111"
	testTicket = "22222222-2222-4222-8222-222222222222"
	otherEvent = "33333333-3333-4333-8333-333333333333"
)

func TestEventKeyMatchesSharedVector(t *testing.T) {
	// Same vector as api QrKeysTest (RFC 5869 HKDF-SHA256, checked with Python cryptography).
	if got := eventKey(testMaster, testEvent); got != "2caf3e4cabbc72a982eb010ecb5d7c296781ee17e9b3d9116631446737273748" {
		t.Fatalf("event key drifted from the Java implementation: %s", got)
	}
	data := qrData(testTicket, testEvent, "seed-abc", 3)
	if got := signEvent(testMaster, testEvent, data); got != "3a5db0fe703d24e98166008ef8a9add4444134c9d33564009cae72e7dde478a5" {
		t.Fatalf("VULA2 signature drifted from the Java implementation: %s", got)
	}
	if eventKey(testMaster, strings.ToUpper(testEvent)) != eventKey(testMaster, testEvent) {
		t.Fatal("event ids must be case-insensitive")
	}
}

func TestEventKeysAreIsolated(t *testing.T) {
	a, b := eventKey(testMaster, testEvent), eventKey(testMaster, otherEvent)
	if a == b || a == testMaster || strings.Contains(a, testMaster) {
		t.Fatal("each event needs its own key, distinct from the master")
	}
}

func TestStolenEventKeyCannotForgeAnotherEvent(t *testing.T) {
	now := time.Now()
	data := qrData(testTicket, testEvent, "seed-abc", 3)
	stolen := eventKey(testMaster, otherEvent)
	forged := sign(stolen, data)
	if verifyQR(testMaster, false, time.Time{}, now, testTicket, testEvent, "seed-abc", 3, forged) {
		t.Fatal("a key from another event must not admit this ticket")
	}
	genuine := signEvent(testMaster, testEvent, data)
	if !verifyQR(testMaster, false, time.Time{}, now, testTicket, testEvent, "seed-abc", 3, strings.ToUpper(genuine)) {
		t.Fatal("a genuine code must scan")
	}
}

func TestSignatureIsAlwaysChecked(t *testing.T) {
	// Regression: the old check skipped the HMAC whenever the QR seed matched the stored seed.
	if verifyQR(testMaster, false, time.Time{}, time.Now(), testTicket, testEvent, "seed-abc", 3, "deadbeef") {
		t.Fatal("a matching seed with a bad signature must be rejected")
	}
	if verifyQR(testMaster, false, time.Time{}, time.Now(), testTicket, testEvent, "seed-abc", 3, "") {
		t.Fatal("an empty signature must be rejected")
	}
}

func TestLegacyCodesOnlyDuringRollout(t *testing.T) {
	now := time.Date(2026, 10, 10, 8, 0, 0, 0, time.UTC)
	data := qrData(testTicket, testEvent, "seed-abc", 3)
	old := sign(testMaster, data)
	if verifyQR(testMaster, true, time.Time{}, now, testTicket, testEvent, "seed-abc", 3, old) {
		t.Fatal("VULA1 must be rejected when no rollout window is set")
	}
	if !verifyQR(testMaster, true, now.Add(time.Hour), now, testTicket, testEvent, "seed-abc", 3, old) {
		t.Fatal("VULA1 should scan inside an explicit rollout window")
	}
	if verifyQR(testMaster, true, now.Add(-time.Second), now, testTicket, testEvent, "seed-abc", 3, old) {
		t.Fatal("VULA1 must be rejected after the rollout window")
	}
	if !parseLegacyUntil("bad").IsZero() || !parseLegacyUntil("").IsZero() {
		t.Fatal("unparseable rollout windows mean never")
	}
}

func TestParseQR(t *testing.T) {
	if _, _, _, _, _, legacy, err := parseQR("VULA2." + qrData(testTicket, testEvent, "s", 1) + ".ab"); err != nil || legacy {
		t.Fatalf("VULA2 should parse: %v", err)
	}
	if _, _, _, _, _, legacy, err := parseQR("VULA1." + qrData(testTicket, testEvent, "s", 1) + ".ab"); err != nil || !legacy {
		t.Fatalf("VULA1 should parse as legacy: %v", err)
	}
	for _, bad := range []string{"", "VULA3.x|y|z|1.ab", "VULA2.not-a-uuid|" + testEvent + "|s|1.ab", "VULA2." + testTicket + "|" + testEvent + "|s|x.ab"} {
		if _, _, _, _, _, _, err := parseQR(bad); err == nil {
			t.Fatalf("%q must not parse", bad)
		}
	}
}

func TestProductionRefusesWeakSecrets(t *testing.T) {
	good1 := "prod-jwt-0123456789abcdef0123456789abcdef"
	good2 := "prod-qr-fedcba9876543210fedcba9876543210"
	cases := []struct{ env, jwt, qr string }{
		{"", "", good2},
		{"production", good1, ""},
		{"production", devJWTSecret, good2},
		{"", good1, devQRSecret},
		{"staging", "short", good2},
		{"production", good1, good1},
	}
	for _, c := range cases {
		if _, _, err := loadSecrets(c.env, c.jwt, c.qr); err == nil {
			t.Fatalf("env=%q must refuse jwt=%q qr=%q", c.env, c.jwt, c.qr)
		}
	}
	if _, _, err := loadSecrets("production", good1, good2); err != nil {
		t.Fatalf("strong secrets should start: %v", err)
	}
}

func TestDevelopmentKeepsDevDefaults(t *testing.T) {
	j, q, err := loadSecrets("development", "", "")
	if err != nil || j != devJWTSecret || q != devQRSecret {
		t.Fatal("local dev must keep working with the dev defaults")
	}
}
