import Fastify from "fastify";
import cors from "@fastify/cors";
import fs from "node:fs";
import path from "node:path";
import { JWT } from "google-auth-library";

const PORT = Number(process.env.WALLET_PORT || 18082);
const ROOT = process.env.WALLET_SECRETS || path.resolve(process.cwd(), "../secrets");
const appleDir = path.join(ROOT, "apple");
const googleKey = path.join(ROOT, "google-wallet.json");

const app = Fastify({ logger: false });
await app.register(cors, { origin: true });

app.get("/health", async () => ({
  ok: true,
  service: "vula-wallet",
  apple: fs.existsSync(path.join(appleDir, "signerCert.pem")),
  google: fs.existsSync(googleKey),
}));

app.post("/sign", async (req) => {
  const pass = req.body || {};
  const out = { signed: false, serialNumber: pass.serialNumber };
  if (fs.existsSync(path.join(appleDir, "signerCert.pem")) && fs.existsSync(path.join(appleDir, "signerKey.pem"))) {
    try {
      const { PKPass } = await import("passkit-generator");
      const wwdr = fs.readFileSync(path.join(appleDir, "wwdr.pem"));
      const signerCert = fs.readFileSync(path.join(appleDir, "signerCert.pem"));
      const signerKey = fs.readFileSync(path.join(appleDir, "signerKey.pem"));
      const pk = await PKPass.from(
        {
          model: path.join(appleDir, "model"),
          certificates: {
            wwdr,
            signerCert,
            signerKey,
            signerKeyPassphrase: process.env.APPLE_PASS_PASSPHRASE || "",
          },
        },
        {
          serialNumber: String(pass.serialNumber || "VULA"),
          description: pass.description || "Azantix ticket",
          organizationName: "Azantix",
          logoText: "Azantix",
          foregroundColor: "rgb(246,239,227)",
          backgroundColor: "rgb(12,9,6)",
          labelColor: "rgb(228,185,59)",
        },
      );
      pk.setBarcodes({ message: pass.qrData || pass.bookingReference, format: "PKBarcodeFormatQR" });
      const buf = pk.getAsBuffer();
      out.applePassB64 = buf.toString("base64");
      out.applePassUrl = "/api/v1/tickets/wallet/apple/" + pass.serialNumber;
      out.signed = true;
    } catch (e) {
      out.appleError = e.message;
    }
  }
  if (fs.existsSync(googleKey)) {
    try {
      const keys = JSON.parse(fs.readFileSync(googleKey, "utf8"));
      const client = new JWT({
        email: keys.client_email,
        key: keys.private_key,
        scopes: ["https://www.googleapis.com/auth/wallet_object.issuer"],
      });
      const claims = {
        iss: keys.client_email,
        aud: "google",
        typ: "savetowallet",
        payload: {
          eventTicketObjects: [
            {
              id: `${process.env.GOOGLE_WALLET_ISSUER || "vula"}.${pass.serialNumber}`,
              classId: `${process.env.GOOGLE_WALLET_ISSUER || "vula"}.vula_ticket`,
              barcode: { type: "QR_CODE", value: pass.qrData || pass.bookingReference },
              eventName: { defaultValue: { language: "en-ZA", value: pass.event?.title || "Azantix" } },
            },
          ],
        },
      };
      out.googleSaveUrl = "https://pay.google.com/gp/v/save/" + (await client.sign(JSON.stringify(claims)));
      out.signed = true;
    } catch (e) {
      out.googleError = e.message;
    }
  }
  return out;
});

await app.listen({ port: PORT, host: "0.0.0.0" });
console.log("Azantix wallet signer on :" + PORT);
