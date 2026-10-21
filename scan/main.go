package main

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

type claims struct {
	Role    string `json:"role"`
	Phone   string `json:"phone"`
	StaffID string `json:"staffId"`
	EventID string `json:"eventId"`
	Gate    string `json:"gate"`
	jwt.RegisteredClaims
}

func main() {
	// Vercel and Render hand the port in PORT; SCAN_PORT still wins for local dev.
	port := getenv("SCAN_PORT", getenv("PORT", "18081"))
	dbURL := getenv("DB_URL", "postgres://vula:vula_dev@127.0.0.1:5432/vula?sslmode=disable")
	jwtSecret, hmacSecret, err := loadSecrets(os.Getenv("VULA_ENV"), os.Getenv("JWT_SECRET"), os.Getenv("QR_HMAC_SECRET"))
	if err != nil {
		log.Fatal(err)
	}
	legacyUntil := parseLegacyUntil(os.Getenv("QR_LEGACY_ACCEPT_UNTIL"))
	windowHours, _ := strconv.Atoi(getenv("QR_WINDOW_HOURS", "4"))

	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		log.Fatal(err)
	}
	defer pool.Close()

	rdb := redis.NewClient(&redis.Options{Addr: getenv("REDIS_ADDR", "127.0.0.1:6379")})

	r := gin.Default()
	r.Use(cors.New(cors.Config{
		AllowAllOrigins: true,
		AllowMethods:    []string{"GET", "POST", "OPTIONS"},
		AllowHeaders:    []string{"*"},
	}))
	r.GET("/health", func(c *gin.Context) { c.JSON(200, gin.H{"ok": true, "service": "vula-scan"}) })

	api := r.Group("/api/v1")
	api.POST("/scan/validate", func(c *gin.Context) {
		cl, err := parseJWT(c, jwtSecret)
		if err != nil {
			c.JSON(401, gin.H{"error": "Sign in as staff"})
			return
		}
		if !gateStaff(cl.Role) {
			c.JSON(403, gin.H{"error": "Only gate staff can scan tickets"})
			return
		}
		var body struct {
			QRData     string `json:"qrData"`
			Gate       string `json:"gate"`
			ScanMethod string `json:"scanMethod"`
		}
		if err := c.BindJSON(&body); err != nil {
			c.JSON(400, gin.H{"error": "Invalid body"})
			return
		}
		res, code := validate(ctx, pool, rdb, hmacSecret, legacyUntil, windowHours, cl, body.QRData, body.Gate, body.ScanMethod)
		c.JSON(code, res)
	})
	api.GET("/scan/cache/:eventId", func(c *gin.Context) {
		cl, err := parseJWT(c, jwtSecret)
		if err != nil {
			c.JSON(401, gin.H{"error": "Sign in as staff"})
			return
		}
		eventID := c.Param("eventId")
		if !cacheAllowed(cl, eventID) {
			c.JSON(403, gin.H{"error": "Scan cache is only for your gate"})
			return
		}
		rows, err := pool.Query(ctx, `SELECT t.id, t.event_id, t.qr_seed, t.status, t.scan_count, t.booking_reference,
			COALESCE(u.first_name,'Guest'), COALESCE(tt.name,'Ticket'), COALESCE(t.nfc_uid,''), t.unseals_at
			FROM tickets t JOIN users u ON u.id=t.user_id JOIN ticket_types tt ON tt.id=t.ticket_type_id
			WHERE t.event_id=$1 AND t.status IN ('valid','used')`, eventID)
		if err != nil {
			c.JSON(500, gin.H{"error": err.Error()})
			return
		}
		defer rows.Close()
		list := []gin.H{}
		for rows.Next() {
			var id, eid, seed, status, ref, first, ttype, nfc string
			var scans int
			var unseals sqlNullTime
			if err := rows.Scan(&id, &eid, &seed, &status, &scans, &ref, &first, &ttype, &nfc, &unseals); err != nil {
				continue
			}
			var unseal any
			if unseals.Valid {
				unseal = unseals.Time.UTC().Format(time.RFC3339)
			} else {
				unseal = ""
			}
			list = append(list, gin.H{"ticketId": id, "eventId": eid, "qrSeed": seed, "status": status,
				"scanCount": scans, "bookingReference": ref, "firstName": first, "ticketType": ttype, "nfcUid": nfc,
				"unsealsAt": unseal})
		}
		// Only this event's derived key leaves the server, never the master QR_HMAC_SECRET.
		c.JSON(200, gin.H{"tickets": list, "eventKey": eventKey(hmacSecret, eventID), "keyVersion": "VULA2", "windowHours": windowHours, "downloadedAt": time.Now()})
	})
	log.Println("Azantix scan service on :" + port)
	if err := r.Run("0.0.0.0:" + port); err != nil {
		log.Fatal(err)
	}
}

func validate(ctx context.Context, pool *pgxpool.Pool, rdb *redis.Client, secret string, legacyUntil time.Time, windowHours int, cl *claims, qr, gate, method string) (gin.H, int) {
	rotating := strings.HasPrefix(qr, rotatingPrefix)
	var ticketID, eventID, seed, sig string
	var window int
	var step int64
	var legacy bool
	var err error
	if rotating {
		ticketID, eventID, step, sig, err = parseRotating(qr)
	} else {
		ticketID, eventID, seed, window, sig, legacy, err = parseQR(qr)
	}
	if err != nil {
		return gin.H{"valid": false, "severity": "red", "message": err.Error()}, 200
	}
	if cl.EventID != "" && cl.EventID != eventID {
		return gin.H{"valid": false, "severity": "red", "message": "Wrong event"}, 200
	}
	if rotating {
		if d := step - qrStep(time.Now()); d > skewSteps || d < -skewSteps {
			return gin.H{"valid": false, "severity": "red", "message": "Expired code (screenshot?) — ask the guest to open the live ticket"}, 200
		}
	} else {
		cur := time.Now().UTC().Hour() / max(windowHours, 1)
		prev := (cur + 24/max(windowHours, 1) - 1) % (24 / max(windowHours, 1))
		if window != cur && window != prev {
			return gin.H{"valid": false, "severity": "red", "message": "Expired QR — ask the guest to refresh"}, 200
		}
	}
	var status string
	var scanCount int
	var first, ttype, ref, dbSeed string
	var userID uuid.UUID
	var unsealsAt, doors sqlNullTime
	var sealHours sqlNullInt32
	var revoked bool
	var realEventID string
	var rotatingOnly bool
	err = pool.QueryRow(ctx, `SELECT t.rotating_qr, t.event_id::text, t.status, t.scan_count, t.qr_seed, t.booking_reference, t.user_id,
		t.unseals_at, e.start_date_time, e.seal_hours_before,
		COALESCE(u.first_name,'Guest'), COALESCE(tt.name,'Ticket'),
		EXISTS(SELECT 1 FROM revoked_qr_seeds r WHERE r.ticket_id = t.id AND r.qr_seed = $2)
		FROM tickets t
		JOIN users u ON u.id=t.user_id
		JOIN ticket_types tt ON tt.id=t.ticket_type_id
		JOIN events e ON e.id=t.event_id
		WHERE t.id=$1`, ticketID, seed).Scan(&rotatingOnly, &realEventID, &status, &scanCount, &dbSeed, &ref, &userID, &unsealsAt, &doors, &sealHours, &first, &ttype, &revoked)
	if err != nil {
		return gin.H{"valid": false, "severity": "red", "message": "Unknown ticket"}, 200
	}
	if !strings.EqualFold(realEventID, eventID) || (cl.EventID != "" && !strings.EqualFold(cl.EventID, realEventID)) {
		return gin.H{"valid": false, "severity": "red", "message": "Wrong event"}, 200
	}
	eventID = realEventID
	if !rotating && rotatingOnly {
		msg := "Old code or screenshot — ask the guest to open the ticket in the app"
		logInvalid(ctx, pool, ticketID, eventID, gateOr(gate, cl.Gate), or(method, "qr"), msg)
		return gin.H{"valid": false, "severity": "red", "message": msg, "bookingReference": ref}, 200
	}
	if rotating {
		// A rotating code carries no seed; its signature is checked against the live seed below.
		seed, revoked = dbSeed, false
	}
	if msg, no := resaleRejected(status, seed, dbSeed, revoked); no {
		logInvalid(ctx, pool, ticketID, eventID, gateOr(gate, cl.Gate), or(method, "qr"), msg)
		return gin.H{"valid": false, "severity": "red", "message": msg, "bookingReference": ref}, 200
	}
	var ticketUnseal *time.Time
	if unsealsAt.Valid {
		t := unsealsAt.Time
		ticketUnseal = &t
	}
	var hours *int
	if sealHours.Valid {
		h := int(sealHours.Int32)
		hours = &h
	}
	var doorTime time.Time
	if doors.Valid {
		doorTime = doors.Time
	}
	if msg, no := sealedRejected(effectiveUnseal(ticketUnseal, doorTime, hours), time.Now()); no {
		logInvalid(ctx, pool, ticketID, eventID, gateOr(gate, cl.Gate), or(method, "qr"), msg)
		return gin.H{"valid": false, "severity": "red", "message": msg, "bookingReference": ref}, 200
	}
	if status != "valid" && status != "used" {
		logInvalid(ctx, pool, ticketID, eventID, gateOr(gate, cl.Gate), or(method, "qr"), "Ticket not valid")
		return gin.H{"valid": false, "severity": "red", "message": "Ticket not valid (" + status + ")"}, 200
	}
	// Always verify the signature (previously it was skipped whenever the seed matched).
	sigOK := false
	if rotating {
		sigOK = verifyRotating(secret, realEventID, ticketID, dbSeed, step, sig, time.Now())
	} else {
		sigOK = verifyQR(secret, legacy, legacyUntil, time.Now(), ticketID, realEventID, dbSeed, window, sig)
	}
	if !sigOK {
		logInvalid(ctx, pool, ticketID, eventID, gateOr(gate, cl.Gate), or(method, "qr"), "Tampered QR")
		return gin.H{"valid": false, "severity": "red", "message": "Tampered QR"}, 200
	}
	dupKey := "scan:" + ticketID
	if n, _ := rdb.Incr(ctx, dupKey).Result(); n > 1 || scanCount > 0 {
		_ = rdb.Expire(ctx, dupKey, 12*time.Hour).Err()
		_, _ = pool.Exec(ctx, `INSERT INTO scan_logs (id, ticket_id, event_id, gate, scan_method, result, invalid_reason, scanned_at)
			VALUES ($1,$2,$3,$4,$5,'duplicate','Already scanned',NOW())`, uuid.New(), ticketID, eventID, gateOr(gate, cl.Gate), or(method, "qr"))
		emitScan(ctx, rdb, eventID, ticketID, gateOr(gate, cl.Gate), "duplicate", or(method, "qr"))
		return gin.H{"valid": false, "duplicate": true, "severity": "yellow", "firstName": first, "ticketType": ttype,
			"scanCount": scanCount, "bookingReference": ref, "message": "Already scanned"}, 200
	}
	_ = rdb.Expire(ctx, dupKey, 12*time.Hour).Err()
	_, _ = pool.Exec(ctx, `UPDATE tickets SET scan_count=scan_count+1, status='used', last_scanned_at=NOW(), last_scanned_gate=$2, updated_at=NOW() WHERE id=$1`, ticketID, gateOr(gate, cl.Gate))
	_, _ = pool.Exec(ctx, `INSERT INTO scan_logs (id, ticket_id, event_id, gate, scan_method, result, scanned_at)
		VALUES ($1,$2,$3,$4,$5,'valid',NOW())`, uuid.New(), ticketID, eventID, gateOr(gate, cl.Gate), or(method, "qr"))
	emitScan(ctx, rdb, eventID, ticketID, gateOr(gate, cl.Gate), "valid", or(method, "qr"))
	return gin.H{"valid": true, "duplicate": false, "severity": "green", "firstName": first, "ticketType": ttype,
		"scanCount": scanCount + 1, "bookingReference": ref, "message": "Welcome in"}, 200
}

func parseQR(qr string) (ticketID, eventID, seed string, window int, sig string, legacy bool, err error) {
	switch {
	case strings.HasPrefix(qr, qrPrefix):
	case strings.HasPrefix(qr, legacyPrefix):
		legacy = true
	default:
		return "", "", "", 0, "", false, fmt.Errorf("Not an Azantix ticket")
	}
	last := strings.LastIndex(qr, ".")
	if last < 7 {
		return "", "", "", 0, "", false, fmt.Errorf("Malformed QR")
	}
	sig = qr[last+1:]
	parts := strings.Split(qr[6:last], "|")
	if len(parts) != 4 {
		return "", "", "", 0, "", false, fmt.Errorf("Malformed QR")
	}
	if _, perr := uuid.Parse(parts[0]); perr != nil {
		return "", "", "", 0, "", false, fmt.Errorf("Malformed QR")
	}
	if _, perr := uuid.Parse(parts[1]); perr != nil {
		return "", "", "", 0, "", false, fmt.Errorf("Malformed QR")
	}
	window, err = strconv.Atoi(parts[3])
	if err != nil {
		return "", "", "", 0, "", false, fmt.Errorf("Malformed QR")
	}
	return parts[0], parts[1], parts[2], window, sig, legacy, nil
}

func sign(secret, data string) string {
	m := hmac.New(sha256.New, []byte(secret))
	m.Write([]byte(data))
	return hex.EncodeToString(m.Sum(nil))
}

func gateStaff(role string) bool {
	return doorTillAllowed(role)
}

type sqlNullTime = sql.NullTime
type sqlNullInt32 = sql.NullInt32

func logInvalid(ctx context.Context, pool *pgxpool.Pool, ticketID, eventID, gate, method, reason string) {
	_, _ = pool.Exec(ctx, `INSERT INTO scan_logs (id, ticket_id, event_id, gate, scan_method, result, invalid_reason, scanned_at)
		VALUES ($1,$2,$3,$4,$5,'invalid',$6,NOW())`, uuid.New(), ticketID, eventID, gate, method, reason)
}

func cacheAllowed(cl *claims, eventID string) bool {
	if cl == nil || !gateStaff(cl.Role) || cl.EventID == "" {
		return false
	}
	return cl.EventID == eventID
}

func parseJWT(c *gin.Context, secret string) (*claims, error) {
	h := c.GetHeader("Authorization")
	if !strings.HasPrefix(h, "Bearer ") {
		return nil, fmt.Errorf("missing")
	}
	tok := strings.TrimPrefix(h, "Bearer ")
	parsed, err := jwt.ParseWithClaims(tok, &claims{}, func(t *jwt.Token) (any, error) {
		return []byte(secret), nil
	})
	if err != nil || !parsed.Valid {
		return nil, fmt.Errorf("invalid")
	}
	return parsed.Claims.(*claims), nil
}

func getenv(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}
func or(a, b string) string {
	if a == "" {
		return b
	}
	return a
}
func gateOr(a, b string) string { return or(a, or(b, "Main")) }

func emitScan(ctx context.Context, rdb *redis.Client, eventID, ticketID, gate, result, method string) {
	payload, _ := json.Marshal(map[string]any{
		"topic": "gate.scanned", "eventId": eventID, "ticketId": ticketID, "gate": gate,
		"result": result, "method": method, "at": time.Now().Format(time.RFC3339),
	})
	_ = rdb.XAdd(ctx, &redis.XAddArgs{Stream: "vula.gate.scanned", Values: map[string]any{"payload": string(payload)}}).Err()
}
func max(a, b int) int {
	if a > b {
		return a
	}
	return b
}

func init() { _ = http.StatusOK }
