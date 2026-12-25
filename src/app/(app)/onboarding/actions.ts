"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AppError } from "@/lib/errors";
import { readableErrorMessage } from "@/lib/form-errors";
import { getAppSession } from "@/lib/session";
import { checkUsernameAvailability, completeOnboarding } from "@/modules/users/service";
import type { ActionState } from "@/lib/action-state";

export async function checkUsernameAction(rawUsername: string): Promise<ActionState> {
  const session = await getAppSession();
  if (!session) return { ok: false, message: "Sign in to continue." };
  try {
    const result = await checkUsernameAvailability(session.userId, rawUsername);
    return { ok: result.available, message: result.message };
  } catch (error) {
    if (error instanceof AppError) {
      return {
        ok: false,
        message: readableErrorMessage(error.message, error.fieldErrors),
        retryAfterSeconds:
          "retryAfterSeconds" in error ? Number(error.retryAfterSeconds) : undefined,
      };
    }
    return { ok: false, message: "Could not check that username right now." };
  }
}

export async function completeOnboardingAction(input: unknown): Promise<ActionState> {
  const session = await getAppSession();
  if (!session) return { ok: false, message: "Sign in to continue." };
  try {
    await completeOnboarding(session.userId, input);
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
  revalidatePath("/", "layout");
  redirect("/home");
}
