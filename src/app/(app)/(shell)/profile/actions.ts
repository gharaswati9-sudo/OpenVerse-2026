"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { AppError } from "@/lib/errors";
import { readableErrorMessage } from "@/lib/form-errors";
import { getAppSession } from "@/lib/session";
import { updateProfile } from "@/modules/users/service";

export async function updateProfileAction(input: unknown): Promise<ActionState> {
  const session = await getAppSession();
  if (!session) return { ok: false, message: "Sign in to continue." };
  try {
    const profile = await updateProfile(session.userId, input);
    revalidatePath("/home");
    revalidatePath("/profile");
    if (profile.user.username) {
      revalidatePath(`/u/${profile.user.username}`);
    }
    return { ok: true, message: "Profile saved." };
  } catch (error) {
    if (error instanceof AppError) {
      return {
        ok: false,
        message: readableErrorMessage(error.message, error.fieldErrors),
        fieldErrors: error.fieldErrors,
      };
    }
    throw error;
  }
}
