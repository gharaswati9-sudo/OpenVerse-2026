"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/action-state";
import { AppError } from "@/lib/errors";
import { readableErrorMessage } from "@/lib/form-errors";
import { getAppSession } from "@/lib/session";
import { changeUsername, updatePrivacy } from "@/modules/users/service";

export async function changeUsernameAction(input: unknown): Promise<ActionState> {
  const session = await getAppSession();
  if (!session) return { ok: false, message: "Sign in to continue." };
  try {
    const user = await changeUsername(session.userId, input);
    revalidatePath("/", "layout");
    revalidatePath("/settings");
    revalidatePath("/profile");
    revalidatePath(`/u/${user.username}`);
    return { ok: true, message: "Username updated." };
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

export async function updatePrivacyAction(input: unknown): Promise<ActionState> {
  const session = await getAppSession();
  if (!session) return { ok: false, message: "Sign in to continue." };
  try {
    const profile = await updatePrivacy(session.userId, input);
    revalidatePath("/settings");
    revalidatePath("/profile");
    if (profile.user.username) {
      revalidatePath(`/u/${profile.user.username}`);
    }
    return { ok: true, message: "Privacy settings saved." };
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
