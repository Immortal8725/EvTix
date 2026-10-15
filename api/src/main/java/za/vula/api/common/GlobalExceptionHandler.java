package za.vula.api.common;

import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

/** 401 is only for missing or bad sign-in. Everything else maps to 400, 403, 404 or 500. */
@RestControllerAdvice
public class GlobalExceptionHandler {
	private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

	static ResponseEntity<Map<String, Object>> body(int status, String message) {
		return ResponseEntity.status(status).body(Map.of("error", message, "status", status));
	}

	@ExceptionHandler(AccessDeniedException.class)
	public ResponseEntity<Map<String, Object>> denied(AccessDeniedException ex) {
		return body(403, "You do not have access to that");
	}

	@ExceptionHandler(AuthenticationException.class)
	public ResponseEntity<Map<String, Object>> unauthenticated(AuthenticationException ex) {
		return body(401, "Sign in to continue");
	}

	@ExceptionHandler(ApiException.class)
	public ResponseEntity<Map<String, Object>> handle(ApiException ex) {
		return body(ex.getStatus().value(), ex.getMessage());
	}

	@ExceptionHandler(MethodArgumentNotValidException.class)
	public ResponseEntity<Map<String, Object>> handleValid(MethodArgumentNotValidException ex) {
		String msg = ex.getBindingResult().getFieldErrors().stream()
				.findFirst()
				.map(e -> e.getField() + " " + e.getDefaultMessage())
				.orElse("Invalid request");
		return body(400, msg);
	}

	@ExceptionHandler({MethodArgumentTypeMismatchException.class, IllegalArgumentException.class,
			HttpMessageNotReadableException.class})
	public ResponseEntity<Map<String, Object>> badInput(Exception ex) {
		return body(400, "Invalid request: check the IDs and fields you sent");
	}

	@ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
	public ResponseEntity<Map<String, Object>> tooBig(Exception ex) {
		return body(400, "Photos must be 10 MB or smaller");
	}

	@ExceptionHandler({org.springframework.web.multipart.support.MissingServletRequestPartException.class,
			org.springframework.web.bind.MissingServletRequestParameterException.class,
			org.springframework.web.multipart.MultipartException.class})
	public ResponseEntity<Map<String, Object>> missingPart(Exception ex) {
		return body(400, "Choose a photo to upload");
	}

	@ExceptionHandler(DataIntegrityViolationException.class)
	public ResponseEntity<Map<String, Object>> integrity(DataIntegrityViolationException ex) {
		return body(400, "Some required fields are missing or invalid");
	}

	@ExceptionHandler(NullPointerException.class)
	public ResponseEntity<Map<String, Object>> missing(NullPointerException ex) {
		log.warn("Request missing a field", ex);
		za.vula.api.ops.ErrorTracking.capture(ex);
		return body(400, "Some required fields are missing");
	}

	@ExceptionHandler(Exception.class)
	public ResponseEntity<Map<String, Object>> unexpected(Exception ex) {
		if (ex instanceof ErrorResponse framework) {
			int status = framework.getStatusCode().value();
			return body(status, status == 404 ? "Not found" : "Request could not be handled");
		}
		log.error("Unhandled error", ex);
		za.vula.api.ops.ErrorTracking.capture(ex);
		return body(500, "Something went wrong on our side. Please try again.");
	}
}
