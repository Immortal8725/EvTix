package za.vula.api.admin;

import static org.junit.jupiter.api.Assertions.*;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;

/**
 * Static schema guard for the Super Admin BI SQL (no database needed).
 *
 * The original AdminBiService tests mocked NamedParameterJdbcTemplate, so SQL that real Postgres
 * rejects shipped to production and made GET /api/v1/admin/bi/overview return 500:
 * "subquery uses ungrouped column e.city from outer query" (eventsByCity / eventsByCategory used
 * GROUP BY 1 while correlated subqueries referenced e.city / e.category).
 *
 * This test checks every SQL statement in AdminBiService against the Flyway migrations:
 *  - every FROM/JOIN table exists,
 *  - every qualified alias.column exists on the table, CTE or derived table it refers to,
 *  - in a grouped query, a correlated subquery may only reference outer columns that are grouped
 *    directly (Postgres does not treat columns inside a GROUP BY expression or GROUP BY ordinal as grouped).
 * {@link AdminBiPostgresIntegrationTest} additionally executes every query on real Postgres when available.
 */
class AdminBiSchemaVerificationTest {

	static final Path SERVICE = Path.of("src/main/java/za/vula/api/admin/AdminBiService.java");
	static final Path MIGRATIONS = Path.of("src/main/resources/db/migration");

	static final Set<String> KEYWORDS = Set.of("select", "from", "where", "join", "left", "right", "full", "outer",
			"inner", "on", "as", "and", "or", "not", "null", "is", "in", "group", "order", "by", "limit", "asc", "desc",
			"distinct", "case", "when", "then", "else", "end", "union", "all", "with", "filter", "using", "cross",
			"lateral", "offset", "having", "between", "like", "set", "values", "do", "conflict", "update", "returning");

	// ---------------- Flyway schema ----------------

	static Map<String, Set<String>> flywaySchema() throws IOException {
		List<Path> files;
		try (Stream<Path> s = Files.list(MIGRATIONS)) {
			files = s.filter(p -> p.getFileName().toString().matches("V\\d+__.*\\.sql"))
					.sorted((a, b) -> Integer.compare(version(a), version(b))).toList();
		}
		Map<String, Set<String>> tables = new HashMap<>();
		for (Path f : files) {
			String sql = Files.readString(f).replaceAll("--[^\\n]*", "");
			Matcher c = Pattern.compile("CREATE TABLE (?:IF NOT EXISTS )?(\\w+)\\s*\\((.*?)\\n\\)\\s*;",
					Pattern.CASE_INSENSITIVE | Pattern.DOTALL).matcher(sql);
			while (c.find()) {
				Set<String> cols = tables.computeIfAbsent(c.group(1).toLowerCase(Locale.ROOT), k -> new HashSet<>());
				for (String d : splitTop(c.group(2))) {
					String t = d.trim();
					if (t.isEmpty()) continue;
					String w = t.split("\\s+")[0].replace("\"", "").toLowerCase(Locale.ROOT);
					if (Set.of("primary", "unique", "constraint", "foreign", "check").contains(w)) continue;
					cols.add(w);
				}
			}
			Matcher a = Pattern.compile("ALTER TABLE (?:IF EXISTS )?(?:ONLY )?(\\w+)(.*?);",
					Pattern.CASE_INSENSITIVE | Pattern.DOTALL).matcher(sql);
			while (a.find()) {
				Set<String> cols = tables.computeIfAbsent(a.group(1).toLowerCase(Locale.ROOT), k -> new HashSet<>());
				Matcher add = Pattern.compile("ADD COLUMN (?:IF NOT EXISTS )?(\\w+)", Pattern.CASE_INSENSITIVE).matcher(a.group(2));
				while (add.find()) cols.add(add.group(1).toLowerCase(Locale.ROOT));
				Matcher drop = Pattern.compile("DROP COLUMN (?:IF EXISTS )?(\\w+)", Pattern.CASE_INSENSITIVE).matcher(a.group(2));
				while (drop.find()) cols.remove(drop.group(1).toLowerCase(Locale.ROOT));
				Matcher ren = Pattern.compile("RENAME COLUMN (\\w+) TO (\\w+)", Pattern.CASE_INSENSITIVE).matcher(a.group(2));
				while (ren.find()) {
					cols.remove(ren.group(1).toLowerCase(Locale.ROOT));
					cols.add(ren.group(2).toLowerCase(Locale.ROOT));
				}
			}
			Matcher d = Pattern.compile("DROP TABLE (?:IF EXISTS )?(\\w+)", Pattern.CASE_INSENSITIVE).matcher(sql);
			while (d.find()) tables.remove(d.group(1).toLowerCase(Locale.ROOT));
		}
		return tables;
	}

	static int version(Path p) {
		Matcher m = Pattern.compile("^V(\\d+)__").matcher(p.getFileName().toString());
		return m.find() ? Integer.parseInt(m.group(1)) : 0;
	}

	// ---------------- Extract SQL from the Java source ----------------

	/** All complete SQL statements (SELECT/WITH/INSERT/DELETE) built by AdminBiService, with every combination of optional fragments. */
	static List<String> statements() throws IOException {
		String src = stripComments(Files.readString(SERVICE));
		LinkedHashSet<String> out = new LinkedHashSet<>();
		// String sql = "...";  / StringBuilder sql = new StringBuilder("...")
		Matcher decl = Pattern.compile("\\b(?:String|StringBuilder)\\s+(\\w+)\\s*=\\s*(?:new StringBuilder\\(\\s*)?").matcher(src);
		Set<String> vars = new LinkedHashSet<>();
		while (decl.find()) vars.add(decl.group(1));
		Matcher dm = Pattern.compile("\\b(?:String|StringBuilder)\\s+(\\w+)\\s*=\\s*(?:new StringBuilder\\(\\s*)?").matcher(src);
		while (dm.find()) {
			scope = methodAround(src, dm.start());
			for (String s : variableValues(src, dm.group(1), new HashSet<>())) addIfStatement(out, s);
			scope = null;
		}
		// inline db.xxx("...") / count("...") / safeCount("name", "...")
		Matcher call = Pattern.compile("(?:db\\.(?:queryForList|queryForMap|queryForObject|update)\\(|\\bcount\\(|\\bsafeCount\\(\\s*\"[^\"]*\",\\s*)").matcher(src);
		while (call.find()) {
			scope = methodAround(src, call.start());
			String expr = readExpression(src, call.end());
			if (expr.contains("\"")) for (String s : eval(src, expr, new HashSet<>())) addIfStatement(out, s);
			scope = null;
		}
		return new ArrayList<>(out);
	}

	static void addIfStatement(Set<String> out, String s) {
		String t = s.replaceAll("\\s+", " ").trim();
		if (t.matches("(?is)^(SELECT|WITH|INSERT INTO|DELETE FROM|UPDATE)\\b.*")) out.add(t);
	}

	static String stripComments(String src) {
		return src.replaceAll("(?s)/\\*.*?\\*/", "").replaceAll("(?m)^\\s*//.*$", "");
	}

	static String scope = null;

	/** Body of the method around a position, so same-named locals in other methods don't mix. */
	static String methodAround(String src, int at) {
		Matcher m = Pattern.compile("\\n\\t(?:private|public|static)[^\\n]*\\{").matcher(src);
		int start = 0;
		int end = src.length();
		while (m.find()) {
			if (m.start() <= at) start = m.start();
			else { end = m.start(); break; }
		}
		return src.substring(start, end);
	}

	static List<String> variableValues(String srcAll, String name, Set<String> visiting) throws IOException {
		String src = scope != null ? scope : srcAll;
		if (!visiting.add(name)) return List.of("");
		LinkedHashSet<String> vals = new LinkedHashSet<>();
		Matcher m = Pattern.compile("\\b(?:String|StringBuilder)\\s+" + name + "\\s*=\\s*(?:new StringBuilder\\(\\s*)?").matcher(src);
		while (m.find()) {
			String expr = readExpression(src, m.end());
			vals.addAll(eval(src, expr, visiting));
		}
		Matcher ap = Pattern.compile("\\b" + name + "\\.append\\(").matcher(src);
		while (ap.find()) {
			String expr = readExpression(src, ap.end());
			List<String> frags = eval(src, expr, visiting);
			LinkedHashSet<String> next = new LinkedHashSet<>();
			for (String base : vals) for (String f : frags) next.add(base + f);
			vals = next;
		}
		visiting.remove(name);
		// optional fragments may also be absent
		if (vals.stream().anyMatch(v -> !v.isBlank())) vals.add("");
		return new ArrayList<>(vals);
	}

	/** Reads a Java expression until the matching close paren / comma / semicolon at depth 0. */
	static String readExpression(String src, int i) {
		int depth = 0;
		int j = i;
		while (j < src.length()) {
			char ch = src.charAt(j);
			if (ch == '"' || ch == '\'') {
				char q = ch;
				j++;
				while (j < src.length() && src.charAt(j) != q) {
					if (src.charAt(j) == '\\') j++;
					j++;
				}
			} else if (ch == '(') depth++;
			else if (ch == ')') {
				if (depth == 0) break;
				depth--;
			} else if ((ch == ',' || ch == ';') && depth == 0) break;
			j++;
		}
		return src.substring(i, Math.min(j, src.length()));
	}

	static List<String> eval(String src, String expr, Set<String> visiting) throws IOException {
		List<String> parts = new ArrayList<>();
		int depth = 0;
		StringBuilder cur = new StringBuilder();
		for (int j = 0; j < expr.length(); j++) {
			char ch = expr.charAt(j);
			if (ch == '"' || ch == '\'') {
				char q = ch;
				int k = j + 1;
				while (k < expr.length() && expr.charAt(k) != q) {
					if (expr.charAt(k) == '\\') k++;
					k++;
				}
				cur.append(expr, j, Math.min(k + 1, expr.length()));
				j = k;
				continue;
			}
			if (ch == '(') depth++;
			if (ch == ')') depth--;
			if (ch == '+' && depth == 0) {
				parts.add(cur.toString());
				cur.setLength(0);
			} else cur.append(ch);
		}
		parts.add(cur.toString());
		List<String> acc = new ArrayList<>();
		acc.add("");
		for (String p : parts) {
			List<String> opts = piece(src, p.trim(), visiting);
			List<String> next = new ArrayList<>();
			for (String a : acc) for (String o : opts) next.add(a + o);
			acc = next;
			if (acc.size() > 64) acc = acc.subList(0, 64);
		}
		return acc;
	}

	static List<String> piece(String src, String p, Set<String> visiting) throws IOException {
		while (p.startsWith("(") && p.endsWith(")") && wrapsWhole(p)) p = p.substring(1, p.length() - 1).trim();
		if (p.isEmpty()) return List.of("");
		if (p.startsWith("\"")) {
			StringBuilder sb = new StringBuilder();
			Matcher m = Pattern.compile("\"((?:[^\"\\\\]|\\\\.)*)\"").matcher(p);
			while (m.find()) sb.append(m.group(1).replace("\\\"", "\"").replace("\\\\", "\\"));
			return List.of(sb.toString());
		}
		int q = topLevelChar(p, '?');
		if (q >= 0) {
			int colon = topLevelChar(p.substring(q + 1), ':');
			if (colon >= 0) {
				List<String> r = new ArrayList<>(piece(src, p.substring(q + 1, q + 1 + colon).trim(), visiting));
				r.addAll(piece(src, p.substring(q + 1 + colon + 1).trim(), visiting));
				return r;
			}
		}
		if (p.endsWith(".toString()")) p = p.substring(0, p.length() - ".toString()".length());
		if (p.matches("[A-Za-z_]\\w*")) {
			List<String> v = variableValues(src, p, visiting);
			return v.isEmpty() ? List.of(" ") : v;
		}
		return List.of(" ");
	}

	static boolean wrapsWhole(String p) {
		int depth = 0;
		for (int j = 0; j < p.length(); j++) {
			char ch = p.charAt(j);
			if (ch == '"' || ch == '\'') {
				char q = ch;
				j++;
				while (j < p.length() && p.charAt(j) != q) {
					if (p.charAt(j) == '\\') j++;
					j++;
				}
				continue;
			}
			if (ch == '(') depth++;
			if (ch == ')') {
				depth--;
				if (depth == 0) return j == p.length() - 1;
			}
		}
		return false;
	}

	static int topLevelChar(String p, char target) {
		int depth = 0;
		for (int j = 0; j < p.length(); j++) {
			char ch = p.charAt(j);
			if (ch == '"' || ch == '\'') {
				char q = ch;
				j++;
				while (j < p.length() && p.charAt(j) != q) {
					if (p.charAt(j) == '\\') j++;
					j++;
				}
				continue;
			}
			if (ch == '(') depth++;
			if (ch == ')') depth--;
			if (ch == target && depth == 0) return j;
		}
		return -1;
	}

	// ---------------- SQL analysis ----------------

	static final class Query {
		String sql;
		Map<String, Set<String>> aliases = new HashMap<>(); // alias -> columns (null = unknown/CTE, skip)
		List<String> groupItems = new ArrayList<>();
		boolean grouped;
		List<Query> subqueries = new ArrayList<>(); // correlated or scalar subqueries
		List<Query> derived = new ArrayList<>();
	}

	static List<String> problems;

	static String label(String sql) {
		String s = sql.replaceAll("\\s+", " ");
		return "[" + s.substring(0, Math.min(80, s.length())) + "]";
	}

	static int matchParen(String s, int open) {
		int depth = 0;
		for (int j = open; j < s.length(); j++) {
			char ch = s.charAt(j);
			if (ch == '\'' ) {
				j++;
				while (j < s.length() && s.charAt(j) != '\'') j++;
				continue;
			}
			if (ch == '(') depth++;
			if (ch == ')') {
				depth--;
				if (depth == 0) return j;
			}
		}
		return s.length() - 1;
	}

	static String stripStrings(String sql) {
		return sql.replaceAll("'(?:[^']|'')*'", "''");
	}

	/** Replaces the contents of nested parentheses with spaces. */
	static String topLevel(String sql) {
		StringBuilder sb = new StringBuilder();
		int depth = 0;
		for (int j = 0; j < sql.length(); j++) {
			char ch = sql.charAt(j);
			if (ch == '(') { depth++; sb.append('('); continue; }
			if (ch == ')') { depth--; sb.append(')'); continue; }
			sb.append(depth == 0 ? ch : ' ');
		}
		return sb.toString();
	}

	static List<String> splitTop(String s) {
		List<String> out = new ArrayList<>();
		int depth = 0;
		StringBuilder cur = new StringBuilder();
		for (char ch : s.toCharArray()) {
			if (ch == '(') depth++;
			if (ch == ')') depth--;
			if (ch == ',' && depth == 0) {
				out.add(cur.toString());
				cur.setLength(0);
			} else cur.append(ch);
		}
		out.add(cur.toString());
		return out;
	}

	static Set<String> selectOutputs(String inner) {
		String top = topLevel(stripStrings(inner));
		Matcher m = Pattern.compile("(?is)^\\s*SELECT\\s+(?:DISTINCT\\s+)?(.*?)\\s+FROM\\b").matcher(top);
		Set<String> cols = new HashSet<>();
		if (!m.find()) return null;
		for (String item : splitTop(m.group(1))) {
			String it = item.trim();
			Matcher as = Pattern.compile("(?is).*\\s+AS\\s+(\\w+)$").matcher(it);
			if (as.matches()) cols.add(as.group(1).toLowerCase(Locale.ROOT));
			else {
				String[] parts = it.split("[.\\s]+");
				cols.add(parts[parts.length - 1].toLowerCase(Locale.ROOT));
			}
		}
		return cols;
	}

	static Query parse(String raw, Map<String, Set<String>> schema, Map<String, Set<String>> ctes) {
		return parse(raw, schema, ctes, Map.of());
	}

	static Query parse(String raw, Map<String, Set<String>> schema, Map<String, Set<String>> ctes, Map<String, Set<String>> outerAliases) {
		String sql = stripStrings(raw);
		Query q = new Query();
		q.sql = sql;
		Map<String, Set<String>> localCtes = new HashMap<>(ctes);

		// WITH cte AS (...)
		Set<Integer> cteOpens = new HashSet<>();
		if (sql.trim().toUpperCase(Locale.ROOT).startsWith("WITH")) {
			Matcher w = Pattern.compile("(?:\\bWITH|,)\\s*(\\w+)\\s+AS\\s*\\(", Pattern.CASE_INSENSITIVE).matcher(sql);
			while (w.find()) {
				int open = w.end() - 1;
				int close = matchParen(sql, open);
				cteOpens.add(open);
				String body = sql.substring(open + 1, close);
				Query cq = parse(body, schema, localCtes);
				check(cq, schema, Map.of());
				localCtes.put(w.group(1).toLowerCase(Locale.ROOT), selectOutputs(body));
			}
		}

		collectTables(q, sql, schema, localCtes, cteOpens);

		// pre-scan derived-table aliases so correlated subqueries in the SELECT list can see them
		for (int j = 0; j < sql.length(); j++) {
			if (sql.charAt(j) != '(') continue;
			int close = matchParen(sql, j);
			String inner = sql.substring(j + 1, close);
			if (!inner.trim().matches("(?is)^(SELECT|WITH)\\b.*")) continue;
			String before = sql.substring(0, j).trim().toUpperCase(Locale.ROOT);
			if (before.endsWith("FROM") || before.endsWith("JOIN")) {
				Matcher am = Pattern.compile("^\\s*(?:AS\\s+)?(\\w+)", Pattern.CASE_INSENSITIVE).matcher(sql.substring(close + 1));
				if (am.find() && !KEYWORDS.contains(am.group(1).toLowerCase(Locale.ROOT))) {
					q.aliases.putIfAbsent(am.group(1).toLowerCase(Locale.ROOT), selectOutputs(inner));
				}
			}
			j = close;
		}

		// walk parentheses: subqueries and derived tables
		Map<Integer, Integer> skip = new HashMap<>();
		for (int j = 0; j < sql.length(); j++) {
			if (sql.charAt(j) != '(') continue;
			int close = matchParen(sql, j);
			String inner = sql.substring(j + 1, close);
			if (cteOpens.contains(j)) { skip.put(j, close); j = close; continue; }
			if (inner.trim().matches("(?is)^(SELECT|WITH)\\b.*")) {
				String before = sql.substring(0, j).trim().toUpperCase(Locale.ROOT);
				boolean derivedTable = before.endsWith("FROM") || before.endsWith("JOIN");
				Map<String, Set<String>> visible = new HashMap<>(outerAliases);
				if (!derivedTable) visible.putAll(q.aliases);
				Query sub = parse(inner, schema, localCtes, visible);
				if (derivedTable) {
					q.derived.add(sub);
					Matcher am = Pattern.compile("^\\s*(?:AS\\s+)?(\\w+)", Pattern.CASE_INSENSITIVE).matcher(sql.substring(close + 1));
					if (am.find() && !KEYWORDS.contains(am.group(1).toLowerCase(Locale.ROOT))) {
						q.aliases.put(am.group(1).toLowerCase(Locale.ROOT), selectOutputs(inner));
					}
				} else {
					q.subqueries.add(sub);
				}
				check(sub, schema, visible);
				j = close;
			}
		}

		// FROM / JOIN tables at any depth of this query except nested subqueries: use sql with nested parens blanked,
		// but derived tables' aliases were captured above.
		String flat = blankNested(sql, cteOpens);
		Matcher f = Pattern.compile("\\b(FROM|JOIN|INTO|UPDATE)\\s+(\\w+)(?:\\s+(?:AS\\s+)?(\\w+))?", Pattern.CASE_INSENSITIVE).matcher(flat);
		while (f.find()) {
			String table = f.group(2).toLowerCase(Locale.ROOT);
			String alias = f.group(3) == null ? null : f.group(3).toLowerCase(Locale.ROOT);
			if (alias != null && KEYWORDS.contains(alias)) alias = null;
			if (KEYWORDS.contains(table)) continue;
			if (localCtes.containsKey(table)) {
				q.aliases.put(table, localCtes.get(table));
				if (alias != null) q.aliases.put(alias, localCtes.get(table));
				continue;
			}
			if (!schema.containsKey(table)) {
				problems.add(label(raw) + ": unknown table '" + table + "'");
				continue;
			}
			q.aliases.put(table, schema.get(table));
			if (alias != null) q.aliases.put(alias, schema.get(table));
		}

		String top = topLevel(sql);
		Matcher g = Pattern.compile("\\bGROUP BY\\b(.*?)(\\bORDER BY\\b|\\bLIMIT\\b|\\bHAVING\\b|$)", Pattern.CASE_INSENSITIVE | Pattern.DOTALL).matcher(top);
		if (g.find()) {
			q.grouped = true;
			for (String item : splitTop(g.group(1))) q.groupItems.add(item.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " "));
		}
		return q;
	}

	/** Blanks parentheses that contain SELECT (subqueries/derived/CTEs) but keeps function-call parentheses. */
	static String blankNested(String sql, Set<Integer> cteOpens) {
		StringBuilder sb = new StringBuilder(sql);
		for (int j = 0; j < sql.length(); j++) {
			if (sql.charAt(j) != '(') continue;
			int close = matchParen(sql, j);
			String inner = sql.substring(j + 1, close);
			if (inner.trim().matches("(?is)^(SELECT|WITH)\\b.*")) {
				for (int k = j + 1; k < close; k++) sb.setCharAt(k, ' ');
			}
		}
		return sb.toString();
	}

	static void collectTables(Query q, String sql, Map<String, Set<String>> schema, Map<String, Set<String>> localCtes, Set<Integer> cteOpens) {
		String flat = blankNested(sql, cteOpens);
		Matcher f = Pattern.compile("\\b(FROM|JOIN|INTO|UPDATE)\\s+(\\w+)(?:\\s+(?:AS\\s+)?(\\w+))?", Pattern.CASE_INSENSITIVE).matcher(flat);
		while (f.find()) {
			String table = f.group(2).toLowerCase(Locale.ROOT);
			String alias = f.group(3) == null ? null : f.group(3).toLowerCase(Locale.ROOT);
			if (alias != null && KEYWORDS.contains(alias)) alias = null;
			if (KEYWORDS.contains(table)) continue;
			if (localCtes.containsKey(table)) {
				q.aliases.put(table, localCtes.get(table));
				if (alias != null) q.aliases.put(alias, localCtes.get(table));
				continue;
			}
			if (!schema.containsKey(table)) {
				problems.add(label(sql) + ": unknown table '" + table + "'");
				continue;
			}
			q.aliases.put(table, schema.get(table));
			if (alias != null) q.aliases.put(alias, schema.get(table));
		}
	}

	static void check(Query q, Map<String, Set<String>> schema, Map<String, Set<String>> outerAliases) {
		String flat = blankNested(q.sql, Set.of());
		Matcher c = Pattern.compile("\\b(\\w+)\\.(\\w+)\\b").matcher(flat);
		while (c.find()) {
			String a = c.group(1).toLowerCase(Locale.ROOT);
			String col = c.group(2).toLowerCase(Locale.ROOT);
			if (Character.isDigit(a.charAt(0))) continue;
			if (!q.aliases.containsKey(a) && outerAliases.containsKey(a)) {
				Set<String> ocols = outerAliases.get(a);
				if (ocols != null && !ocols.contains(col)) {
					problems.add(label(q.sql) + ": column " + a + "." + col + " does not exist");
				}
				continue;
			}
			if (!q.aliases.containsKey(a)) {
				problems.add(label(q.sql) + ": unknown table/alias '" + a + "' in " + a + "." + col);
				continue;
			}
			Set<String> cols = q.aliases.get(a);
			if (cols != null && !cols.contains(col)) {
				problems.add(label(q.sql) + ": column " + a + "." + col + " does not exist");
			}
		}
		if (q.grouped) {
			for (Query sub : q.subqueries) checkCorrelated(sub, q);
		}
		for (Query d : q.derived) { /* already checked */ }
	}

	static void checkCorrelated(Query sub, Query outer) {
		String flat = sub.sql;
		Matcher c = Pattern.compile("\\b(\\w+)\\.(\\w+)\\b").matcher(flat);
		while (c.find()) {
			String a = c.group(1).toLowerCase(Locale.ROOT);
			String col = c.group(2).toLowerCase(Locale.ROOT);
			if (!outer.aliases.containsKey(a) || sub.aliases.containsKey(a)) continue;
			boolean ok = outer.groupItems.contains(a + "." + col) || outer.groupItems.contains(col);
			if (!ok) {
				problems.add(label(outer.sql) + ": subquery references outer column " + a + "." + col
						+ " which is not grouped directly (GROUP BY " + outer.groupItems + ")");
			}
		}
		for (Query nested : sub.subqueries) checkCorrelated(nested, outer);
		for (Query d : sub.derived) checkCorrelated(d, outer);
	}

	static List<String> analyseAll(List<String> sqls, Map<String, Set<String>> schema) {
		problems = new ArrayList<>();
		for (String s : sqls) {
			Query q = parse(s, schema, new HashMap<>());
			check(q, schema, Map.of());
		}
		return new ArrayList<>(new TreeSet<>(problems));
	}

	@Test
	void flywaySchemaIsParsed() throws IOException {
		Map<String, Set<String>> schema = flywaySchema();
		assertTrue(schema.size() > 50, "expected many tables, got " + schema.size());
		assertTrue(schema.get("events").containsAll(Set.of("city", "category", "venue_name", "organizer_id", "status")));
		assertTrue(schema.get("orders").containsAll(Set.of("total", "platform_fee", "status", "event_id")));
		assertTrue(schema.get("payouts").containsAll(Set.of("amount", "status", "organizer_id")));
		assertTrue(schema.get("user_profiles").containsAll(Set.of("display_name", "handle")));
		assertTrue(schema.get("feed_interactions").containsAll(Set.of("target_id", "city")));
	}

	@Test
	void everyAdminBiStatementExtracted() throws IOException {
		List<String> sqls = statements();
		assertTrue(sqls.size() >= 18, "expected to extract the BI statements, got " + sqls.size() + ": " + sqls);
		assertTrue(sqls.stream().anyMatch(s -> s.contains("FROM (SELECT ev.id, COALESCE(NULLIF(TRIM(ev.city)")),
				"eventsByCity statement missing: " + sqls);
		assertTrue(sqls.stream().anyMatch(s -> s.contains("FULL OUTER JOIN fi_c")), "trendingCities statement missing");
		assertTrue(sqls.stream().anyMatch(s -> s.startsWith("INSERT INTO platform_settings")), "embed upsert missing");
	}

	@Test
	void everyAdminBiQueryMatchesFlywaySchemaAndPostgresGroupingRules() throws IOException {
		List<String> found = analyseAll(statements(), flywaySchema());
		assertEquals(List.of(), found);
	}

	@Test
	void checkerFlagsTheOriginalProductionBug() throws IOException {
		Map<String, Set<String>> schema = flywaySchema();
		String original = "SELECT COALESCE(NULLIF(TRIM(e.city), ''), 'Unspecified') AS city, COUNT(DISTINCT e.id) AS events_count, "
				+ "COALESCE((SELECT COUNT(*) FROM tickets t JOIN events e2 ON e2.id = t.event_id "
				+ "WHERE COALESCE(NULLIF(TRIM(e2.city), ''), 'Unspecified') = COALESCE(NULLIF(TRIM(e.city), ''), 'Unspecified') "
				+ "AND t.status IN ('valid','used')), 0) AS tickets_sold FROM events e GROUP BY 1";
		List<String> found = analyseAll(List.of(original), schema);
		assertTrue(found.stream().anyMatch(p -> p.contains("outer column e.city")), "should flag GROUP BY 1 bug: " + found);

		String originalCategory = original.replace("e.city", "e.category").replace("'Unspecified'", "'Other'")
				.replace("AS city", "AS category");
		found = analyseAll(List.of(originalCategory), schema);
		assertTrue(found.stream().anyMatch(p -> p.contains("outer column e.category")), "should flag category bug: " + found);

		found = analyseAll(List.of("SELECT e.venue_nme FROM events e"), schema);
		assertTrue(found.stream().anyMatch(p -> p.contains("e.venue_nme")), "should flag unknown column: " + found);

		found = analyseAll(List.of("SELECT COUNT(*) FROM event_payouts"), schema);
		assertTrue(found.stream().anyMatch(p -> p.contains("unknown table 'event_payouts'")), "should flag unknown table: " + found);
	}
}
