package main

import "testing"

func TestGateStaffRejectsBuyersAndOtherRoles(t *testing.T) {
	for _, role := range []string{"", "buyer", "admin", "organizer", "organiser", "vendor"} {
		if gateStaff(role) {
			t.Fatalf("role %q must not validate tickets", role)
		}
	}
	for _, role := range []string{"staff", "scanner", "supervisor", "Scanner"} {
		if !gateStaff(role) {
			t.Fatalf("role %q must be allowed to validate tickets", role)
		}
	}
}

func TestSigningSecretCacheIsStaffAndEventBound(t *testing.T) {
	staff := &claims{Role: "scanner", EventID: "evt-1"}
	if !cacheAllowed(staff, "evt-1") {
		t.Fatal("gate staff should download the cache for their own event")
	}
	if cacheAllowed(staff, "evt-2") {
		t.Fatal("gate staff must not download another event's signing secret")
	}
	if cacheAllowed(&claims{Role: "buyer", EventID: "evt-1"}, "evt-1") {
		t.Fatal("a buyer JWT must not download the signing secret")
	}
	if cacheAllowed(&claims{Role: "admin", EventID: "evt-1"}, "evt-1") {
		t.Fatal("an admin JWT is not gate staff")
	}
	if cacheAllowed(&claims{Role: "scanner"}, "evt-1") {
		t.Fatal("a scanner token with no event must not download the signing secret")
	}
}
