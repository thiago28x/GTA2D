// Email suppression list (do-not-email): unsubscribes, permanent bounces,
// complaints, manual blocks. Marketing/retention sends must check this before
// sending; transactional mail (password reset, verification) must NOT.
// Mixed into MemoryStore/PostgresStore like feature-requests-store.js.

export const SUPPRESSION_REASONS = ["unsubscribe", "bounce", "complaint", "manual"];

export const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

const cleanReason = (reason) => (SUPPRESSION_REASONS.includes(reason) ? reason : "manual");

export const memoryEmailSuppressionMethods = {
  _initEmailSuppressions() {
    this.emailSuppressions = new Map(); // normalized email -> record
  },

  async suppressEmail({ email, reason = "manual", source = "" } = {}) {
    const normalized = normalizeEmail(email);
    if (!normalized) return null;
    const existing = this.emailSuppressions.get(normalized);
    if (existing) return existing; // idempotent: first reason wins
    const record = {
      email: normalized,
      reason: cleanReason(reason),
      source: String(source || "").slice(0, 200),
      createdAt: new Date().toISOString(),
    };
    this.emailSuppressions.set(normalized, record);
    return record;
  },

  async getEmailSuppression(email) {
    return this.emailSuppressions.get(normalizeEmail(email)) ?? null;
  },

  async isEmailSuppressed(email) {
    return this.emailSuppressions.has(normalizeEmail(email));
  },
};

export const pgEmailSuppressionMethods = {
  async suppressEmail({ email, reason = "manual", source = "" } = {}) {
    const normalized = normalizeEmail(email);
    if (!normalized) return null;
    const [row] = await this.sql`
      INSERT INTO email_suppressions (email, reason, source)
      VALUES (${normalized}, ${cleanReason(reason)}, ${String(source || "").slice(0, 200)})
      ON CONFLICT (email) DO NOTHING
      RETURNING email, reason, source, created_at`;
    if (row) return shape(row);
    return this.getEmailSuppression(normalized);
  },

  async getEmailSuppression(email) {
    const [row] = await this.sql`
      SELECT email, reason, source, created_at FROM email_suppressions
      WHERE email = ${normalizeEmail(email)}`;
    return row ? shape(row) : null;
  },

  async isEmailSuppressed(email) {
    const [row] = await this.sql`
      SELECT 1 AS hit FROM email_suppressions WHERE email = ${normalizeEmail(email)}`;
    return Boolean(row);
  },
};

function shape(row) {
  return {
    email: row.email,
    reason: row.reason,
    source: row.source,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}
