package za.vula.api.perf;

import org.hibernate.resource.jdbc.spi.StatementInspector;

/**
 * Counts SQL statements Hibernate prepares on the current thread only, so background jobs on other threads do not
 * skew the numbers. Wired in with hibernate.session_factory.statement_inspector in {@link QueryCountTest}.
 */
public class QueryCounter implements StatementInspector {
	private static final ThreadLocal<int[]> COUNT = ThreadLocal.withInitial(() -> new int[1]);

	@Override
	public String inspect(String sql) {
		COUNT.get()[0]++;
		return sql;
	}

	public static void reset() {
		COUNT.get()[0] = 0;
	}

	public static int count() {
		return COUNT.get()[0];
	}
}
