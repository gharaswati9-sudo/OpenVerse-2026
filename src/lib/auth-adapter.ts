import "server-only";
import PostgresAdapter from "@auth/pg-adapter";
import type { Adapter, AdapterUser } from "next-auth/adapters";
import type pg from "pg";

type SessionUserRow = {
  session_id: string;
  session_token: string;
  session_user_id: string;
  session_expires: Date | string;
} & Record<string, unknown>;

export function createAuthAdapter(pool: pg.Pool): Adapter {
  const base = PostgresAdapter(pool);
  return {
    ...base,
    async getSessionAndUser(sessionToken) {
      if (!sessionToken) return null;
      const result = await pool.query<SessionUserRow>(
        `SELECT s.id AS session_id,
                s."sessionToken" AS session_token,
                s."userId" AS session_user_id,
                s.expires AS session_expires,
                u.*
         FROM sessions s
         JOIN users u ON u.id = s."userId"
         WHERE s."sessionToken" = $1`,
        [sessionToken],
      );
      const row = result.rows[0];
      if (!row) return null;
      const {
        session_id: sessionId,
        session_token: token,
        session_user_id: userId,
        session_expires: expires,
        ...user
      } = row;
      return {
        session: {
          id: sessionId,
          sessionToken: token,
          userId,
          expires: expires instanceof Date ? expires : new Date(expires),
        },
        user: user as unknown as AdapterUser,
      };
    },
  };
}
