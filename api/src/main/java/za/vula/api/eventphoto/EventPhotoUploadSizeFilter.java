package za.vula.api.eventphoto;

import java.io.IOException;
import java.util.regex.Pattern;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Limit this route before multipart parsing, without changing the larger limit for other upload features. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
public class EventPhotoUploadSizeFilter extends OncePerRequestFilter {
    private static final Pattern PATH = Pattern.compile("/api/v1/events/[^/]+/community-photos/?");
    private static final long MAX_REQUEST = EventPhotoRules.MAX_INPUT + 16L * 1024L;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return !"POST".equals(request.getMethod()) || !PATH.matcher(path).matches();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain next)
            throws ServletException, IOException {
        long length = request.getContentLengthLong();
        if (length >= 0 && length <= MAX_REQUEST) {
            next.doFilter(request, response);
            return;
        }
        response.setStatus(length < 0 ? 411 : 413);
        response.setHeader("Cache-Control", "no-store");
        response.setContentType("application/json");
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write("{\"error\":\"Use a JPG or PNG photo up to 2 MB\"}");
    }
}
