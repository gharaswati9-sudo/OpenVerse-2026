import { z } from "zod";

export const requestSignatureSchema = z.object({
  purpose: z.literal("zone_cover"),
  mimeType: z.string().trim().min(3).max(80),
  sizeBytes: z.number().int().positive(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  /** Existing Zone id when replacing a cover; omit when creating a new Zone. */
  parentId: z.string().uuid().optional(),
});

export const completeUploadSchema = z.object({
  assetId: z.string().uuid("Pick a valid upload."),
});

export type RequestSignatureInput = z.infer<typeof requestSignatureSchema>;
export type CompleteUploadInput = z.infer<typeof completeUploadSchema>;
