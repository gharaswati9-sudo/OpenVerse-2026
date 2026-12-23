import { z } from "zod";

export const deletionRequestBodySchema = z.object({
  confirm: z.literal(true, { error: "Confirm that you want to request account deletion." }),
});

export const confirmDeletionSchema = z.object({
  requestId: z.string().uuid("Pick a valid deletion request."),
  token: z.string().trim().min(16, "Enter the confirmation token.").max(256),
});

export type DeletionRequestBody = z.infer<typeof deletionRequestBodySchema>;
export type ConfirmDeletionInput = z.infer<typeof confirmDeletionSchema>;
