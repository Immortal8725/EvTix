package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"
	"time"
)

// Per-event QR keys. Must match api/src/main/java/za/vula/api/common/QrKeys.java exactly:
// HKDF-SHA256 (RFC 5869) with salt "azantix-qr-v2", info "event:"+lower(eventID), 32 bytes, hex.
// The master QR_HMAC_SECRET never leaves the server; a gate's offline cache gets only its event's key.
const (
	qrSalt       = "azantix-qr-v2"
	qrPrefix     = "VULA2."
	legacyPrefix = "VULA1."

	devJWTSecret = "vula-dev-jwt-secret-change-me-32b-min!!"
	devQRSecret  = "vula-dev-qr-hmac-secret-change-me"
	minSecretLen = 32
)

func hmacSHA256(key, data []byte) []byte {
	m := hmac.New(sha256.New, key)
	m.Write(data)
	return m.Sum(nil)
}

func eventKey(master, eventID string) string {
	prk := hmacSHA256([]byte(qrSalt), []byte(master))
	info := append([]byte("event:"+strings.ToLower(eventID)), 0x01)
	return hex.EncodeToString(hmacSHA256(prk, info))
}

func qrData(ticketID, eventID, seed string, window int) string {
	return fmt.Sprintf("%s|%s|%s|%d", ticketID, eventID, seed, window)
}

func signEvent(master, eventID, data string) string {
	return sign(eventKey(master, eventID), data)
}

func sigEqual(got, want string) bool {
	return hmac.Equal([]byte(strings.ToLower(got)), []byte(want))
}

// verifyQR checks the signature against the ticket's real event and stored seed (from the database),
// never the values the QR claims.
func verifyQR(master string, legacy bool, legacyUntil time.Time, now time.Time, ticketID, realEventID, dbSeed string, window int, sig string) bool {
	data := qrData(ticketID, realEventID, dbSeed, window)
	if legacy {
		return !legacyUntil.IsZero() && now.Before(legacyUntil) && sigEqual(sig, sign(master, data))
	}
	return sigEqual(sig, signEvent(master, realEventID, data))
}

func isProduction(env string) bool {
	switch strings.ToLower(strings.TrimSpace(env)) {
	case "development", "dev", "local", "test":
		return false
	}
	return true
}

// startupProblems lists why the scan service must not start. Unset VULA_ENV means production.
func startupProblems(env, jwtSecret, qrSecret string) []string {
	var out []string
	if !isProduction(env) {
		return out
	}
	check := func(name, v, def string) {
		switch {
		case v == "":
			out = append(out, name+" is missing")
		case v == def || strings.Contains(v, "change-me"):
			out = append(out, name+" is still the public dev default")
		case len(v) < minSecretLen:
			out = append(out, fmt.Sprintf("%s must be at least %d bytes", name, minSecretLen))
		}
	}
	check("JWT_SECRET", jwtSecret, devJWTSecret)
	check("QR_HMAC_SECRET", qrSecret, devQRSecret)
	if jwtSecret != "" && jwtSecret == qrSecret {
		out = append(out, "JWT_SECRET and QR_HMAC_SECRET must be different")
	}
	return out
}

// loadSecrets applies dev defaults only in an explicit development environment.
func loadSecrets(env, jwtSecret, qrSecret string) (string, string, error) {
	if !isProduction(env) {
		if jwtSecret == "" {
			jwtSecret = devJWTSecret
		}
		if qrSecret == "" {
			qrSecret = devQRSecret
		}
		return jwtSecret, qrSecret, nil
	}
	if p := startupProblems(env, jwtSecret, qrSecret); len(p) > 0 {
		return "", "", fmt.Errorf("refusing to start Azantix scan service (production): %s. For local dev set VULA_ENV=development or use scripts/dev.sh", strings.Join(p, "; "))
	}
	return jwtSecret, qrSecret, nil
}

func parseLegacyUntil(v string) time.Time {
	if v == "" {
		return time.Time{}
	}
	t, err := time.Parse(time.RFC3339, strings.TrimSpace(v))
	if err != nil {
		return time.Time{}
	}
	return t
}
