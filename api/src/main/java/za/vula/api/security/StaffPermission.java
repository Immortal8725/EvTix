package za.vula.api.security;

/** Admin-console permissions. Super admin sits above admin; admin can never use a super-admin-only permission. */
public enum StaffPermission {
	// Admin (and super admin)
	ORGANISER_REVIEW(false),
	EVENT_REVIEW(false),
	EVENT_TAKEDOWN(false),
	REPORTS(false),
	LOOKUP(false),
	REFUND_SMALL(false),
	// Super admin only
	MANAGE_ADMINS(true),
	PLATFORM_SETTINGS(true),
	PAYOUT_APPROVAL(true),
	REFUND_LARGE(true),
	FINANCE_REPORTS(true),
	ORGANISER_SUSPEND(true),
	AUDIT_LOG(true),
	DATA_DELETION(true),
	FEATURE_EVENTS(true);

	private final boolean superAdminOnly;

	StaffPermission(boolean superAdminOnly) {
		this.superAdminOnly = superAdminOnly;
	}

	public boolean superAdminOnly() {
		return superAdminOnly;
	}
}
