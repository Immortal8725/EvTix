package main

import (
	"net/url"
	"strings"
	"time"
)

func embedAllowed(requestOrigin string, listed []string) bool {
	origin := normalizeOrigin(requestOrigin)
	if origin == "" || len(listed) == 0 {
		return false
	}
	for _, item := range listed {
		if origin == normalizeOrigin(item) {
			return true
		}
	}
	return false
}

func normalizeOrigin(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" || !strings.Contains(raw, "://") {
		return ""
	}
	u, err := url.Parse(raw)
	if err != nil || u.Scheme == "" || u.Host == "" {
		return ""
	}
	scheme := strings.ToLower(u.Scheme)
	if scheme != "http" && scheme != "https" {
		return ""
	}
	host := strings.ToLower(u.Hostname())
	port := u.Port()
	if port == "" || (scheme == "https" && port == "443") || (scheme == "http" && port == "80") {
		return scheme + "://" + host
	}
	return scheme + "://" + host + ":" + port
}

func batchesDue(start, now time.Time, batchSeconds int) int {
	if start.IsZero() || now.Before(start) {
		return 0
	}
	if batchSeconds < 1 {
		batchSeconds = 1
	}
	elapsed := int(now.Sub(start).Seconds())
	if elapsed < 0 {
		elapsed = 0
	}
	return elapsed/batchSeconds + 1
}

func admitQueue(waiting []string, batchSize, batches, alreadyAdmitted int) []string {
	if batchSize < 1 {
		batchSize = 1
	}
	if batches < 0 {
		batches = 0
	}
	room := batches*batchSize - alreadyAdmitted
	if room < 0 {
		room = 0
	}
	if room > len(waiting) {
		room = len(waiting)
	}
	out := make([]string, 0, room)
	out = append(out, waiting[:room]...)
	return out
}

func canCheckout(queueEnabled bool, status string) bool {
	if !queueEnabled {
		return true
	}
	return status == "admitted"
}

func effectiveUnseal(ticketUnseal *time.Time, doors time.Time, hours *int) *time.Time {
	var fromEvent *time.Time
	if hours != nil && *hours >= 0 {
		t := doors.Add(-time.Duration(*hours) * time.Hour)
		fromEvent = &t
	}
	if fromEvent == nil {
		return ticketUnseal
	}
	if ticketUnseal == nil {
		return fromEvent
	}
	if ticketUnseal.After(*fromEvent) {
		return ticketUnseal
	}
	return fromEvent
}

func sealedRejected(unseals *time.Time, now time.Time) (string, bool) {
	if unseals != nil && now.Before(unseals.UTC()) && now.Before(*unseals) {
		return "This ticket is still sealed", true
	}
	if unseals != nil && now.Before(*unseals) {
		return "This ticket is still sealed", true
	}
	return "", false
}

const invalidCodeMessage = "Invalid code: signature check failed"

func resaleRejected(status, payloadSeed, currentSeed string, revoked bool) (string, bool) {
	if status == "transferred" || revoked {
		return "This code was replaced after resale", true
	}
	if payloadSeed != "" && currentSeed != "" && payloadSeed != currentSeed {
		// Not a retired resale code: the code was never issued for this ticket.
		return invalidCodeMessage, true
	}
	return "", false
}

func seatFree(status string, holdExpires *time.Time, now time.Time) bool {
	switch status {
	case "sold":
		return false
	case "held":
		return holdExpires != nil && !holdExpires.After(now)
	case "available":
		return true
	default:
		return false
	}
}

func claimSeat(status string, holdExpires *time.Time, now time.Time) (string, bool) {
	if !seatFree(status, holdExpires, now) {
		return "Seat cannot be double-sold", false
	}
	return "held", true
}

func doorTillAllowed(role string) bool {
	switch strings.ToLower(strings.TrimSpace(role)) {
	case "staff", "scanner", "supervisor":
		return true
	default:
		return false
	}
}
