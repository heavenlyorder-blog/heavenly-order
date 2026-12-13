import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const userSessionsTable = pgTable("user_sessions", {
  id: text("id").primaryKey(),
  qfUserId: text("qf_user_id").notNull(),
  displayName: text("display_name"),
  encryptedAccessToken: text("encrypted_access_token").notNull(),
  encryptedRefreshToken: text("encrypted_refresh_token"),
  tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type UserSessionRow = typeof userSessionsTable.$inferSelect;
export type InsertUserSessionRow = typeof userSessionsTable.$inferInsert;
