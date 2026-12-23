import { z } from "zod";
import { UPLOAD_PURPOSES } from "@/lib/storage/policy";

export const requestSignatureSchema = z.object({
  purpose: z.enum(UPLOAD_PURPOSES),
  mimeType: z.string().trim().min(3).max(80),
  sizeBytes: z.number().int().positive(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  /** Existing Zone id when replacing a cover; existing problem/submission id for attachments. */
  parentId: z.string().uuid().optional(),
});

export const completeUploadSchema = z.object({
  assetId: z.string().uuid("Pick a valid upload."),
});

export type RequestSignatureInput = z.infer<typeof requestSignatureSchema>;
export type CompleteUploadInput = z.infer<typeof completeUploadSchema>;
