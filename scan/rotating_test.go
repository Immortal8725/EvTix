package main

import (
	"testing"
	"time"
)

func TestRotatingSharedVector(t *testing.T) {
	tid := "22222222-2222-4222-8222-222222222222"
	eid := "11111111-1111-4111-8111-111111111111"
	tk := ticketKey("2caf3e4cabbc72a982eb010ecb5d7c296781ee17e9b3d9116631446737273748", tid, "seed-abc")
	if tk != "a6367d13eb796f096d5042adf5770e514ac161a1933066870a3e986836363026" {
		t.Fatalf("ticket key %s", tk)
	}
	if got := rotatingCode(tk, tid, eid, 58000000); got != "VULA3."+tid+"|"+eid+"|58000000.fe7c07324599fb02c17ee6107dec547b" {
		t.Fatalf("code %s", got)
	}
}

func TestRotatingVerify(t *testing.T) {
	master, tid, eid := "m", "22222222-2222-4222-8222-222222222222", "11111111-1111-4111-8111-111111111111"
	now := time.Unix(1_800_000_000, 0)
	code := rotatingCode(ticketKey(eventKey(master, eid), tid, "s1"), tid, eid, qrStep(now))
	a, b, step, sig, err := parseRotating(code)
	if err != nil || a != tid || b != eid {
		t.Fatal("parse", err)
	}
	if !verifyRotating(master, eid, tid, "s1", step, sig, now) {
		t.Fatal("fresh code should pass")
	}
	if verifyRotating(master, eid, tid, "s1", step, sig, now.Add(5*time.Minute)) {
		t.Fatal("stale code should fail")
	}
	if verifyRotating(master, eid, tid, "after-transfer", step, sig, now) {
		t.Fatal("old seed should fail")
	}
}
