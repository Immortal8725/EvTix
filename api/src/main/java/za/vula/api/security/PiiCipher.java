package za.vula.api.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * AES-256-GCM for personal information such as ID and passport numbers (POPIA).
 * The key comes from VULA_PII_KEY, falling back to a key derived from the JWT secret.
 */
public final class PiiCipher {
	private static final SecureRandom RANDOM = new SecureRandom();
	private final SecretKeySpec key;

	public PiiCipher(String secret) {
		try {
			byte[] k = MessageDigest.getInstance("SHA-256").digest(("azantix-pii:" + secret).getBytes(StandardCharsets.UTF_8));
			this.key = new SecretKeySpec(k, "AES");
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	public String encrypt(String plain) {
		try {
			byte[] iv = new byte[12];
			RANDOM.nextBytes(iv);
			Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
			c.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
			byte[] ct = c.doFinal(plain.getBytes(StandardCharsets.UTF_8));
			byte[] out = new byte[iv.length + ct.length];
			System.arraycopy(iv, 0, out, 0, iv.length);
			System.arraycopy(ct, 0, out, iv.length, ct.length);
			return "v1:" + Base64.getEncoder().encodeToString(out);
		} catch (Exception e) {
			throw new IllegalStateException("Could not protect personal information", e);
		}
	}

	public String decrypt(String stored) {
		try {
			byte[] all = Base64.getDecoder().decode(stored.substring(3));
			Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
			c.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, all, 0, 12));
			return new String(c.doFinal(all, 12, all.length - 12), StandardCharsets.UTF_8);
		} catch (Exception e) {
			throw new IllegalStateException("Could not read personal information", e);
		}
	}

	/** Last three characters only, e.g. "•••089". */
	public static String hint(String idNumber) {
		String t = idNumber.trim();
		return "•••" + t.substring(Math.max(0, t.length() - 3));
	}
}
