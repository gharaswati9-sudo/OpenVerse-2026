"use server";

import { signIn } from "@/auth";
import { googleAuthConfigured } from "@/lib/env";

export async function googleSignInAction() {
  if (!googleAuthConfigured) {
    return;
  }
  await signIn("google", { redirectTo: "/home" });
}
