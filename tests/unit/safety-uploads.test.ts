import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  areUsersBlocked,
  canBlockUser,
  canInitiateContact,
  canSubmitReport,
  canViewProfileWhenBlocked,
  isCategoryHiddenByMute,
  isZoneHiddenByMute,
} from "@/modules/safety/policy";
import {
  screenContentFields,
  screenTextForProhibitedContent,
} from "@/modules/safety/content-policy";
import {
  ALLOWED_FORMATS_PARAM,
  EAGER_STRIP_TRANSFORMATION,
  folderForUpload,
  parentTypeForPurpose,
  publicIdForAsset,
  purposeRequiresParent,
  quotaBlockReason,
  validateCompletedAsset,
  validateUploadIntent,
  UPLOAD_POLICIES,
} from "@/lib/storage/policy";
import { buildSignedUpload, signCloudinaryParams } from "@/lib/storage/signature";

describe("safety policy", () => {
  it("only accepts reports for visible targets and blocks self-reports", () => {
    expect(
      canSubmitReport({
        reporterId: "u1",
        targetType: "user",
        targetVisible: false,
        targetOwnerId: "u2",
      }),
    ).toMatchObject({ allowed: false, status: 404, code: "NOT_FOUND" });
    expect(
      canSubmitReport({
        reporterId: "u1",
        targetType: "user",
        targetVisible: true,
        targetOwnerId: "u1",
      }),
    ).toMatchObject({ allowed: false, status: 403, code: "CANNOT_REPORT_SELF" });
    expect(
      canSubmitReport({
        reporterId: "u1",
        targetType: "user",
        targetVisible: true,
        targetOwnerId: "u2",
      }),
    ).toEqual({ allowed: true });
    expect(
      canSubmitReport({
        reporterId: "u1",
        targetType: "zone",
        targetVisible: true,
        targetOwnerId: "u2",
      }),
    ).toEqual({ allowed: true });
    expect(
      canSubmitReport({ reporterId: "u1", targetType: "activity", targetVisible: true }),
    ).toEqual({ allowed: true });
    expect(
      canSubmitReport({ reporterId: "u1", targetType: "zone", targetVisible: false }),
    ).toMatchObject({ allowed: false, status: 404 });
  });

  it("prevents blocking yourself and detects blocks in either direction", () => {
    expect(canBlockUser("u1", "u1")).toBe(false);
    expect(canBlockUser("u1", "u2")).toBe(true);
    const blocks = [{ blockerId: "u1", blockedId: "u2" }];
    expect(areUsersBlocked("u1", "u2", blocks)).toBe(true);
    expect(areUsersBlocked("u2", "u1", blocks)).toBe(true);
    expect(areUsersBlocked("u1", "u3", blocks)).toBe(false);
    expect(areUsersBlocked("u3", "u4", [])).toBe(false);
  });

  it("stops blocked users from initiating contact while keeping self-contact allowed", () => {
    expect(canInitiateContact("u1", "u1", true)).toBe(true);
    expect(canInitiateContact("u1", "u2", true)).toBe(false);
    expect(canInitiateContact("u1", "u2", false)).toBe(true);
  });

  it("hides profiles from blocked viewers but not from anonymous or owner viewers", () => {
    expect(canViewProfileWhenBlocked(null, "u2", true)).toBe(true);
    expect(canViewProfileWhenBlocked("u2", "u2", true)).toBe(true);
    expect(canViewProfileWhenBlocked("u1", "u2", true)).toBe(false);
    expect(canViewProfileWhenBlocked("u1", "u2", false)).toBe(true);
  });

  it("checks mute hides case-insensitively and accepts arrays or sets", () => {
    expect(isZoneHiddenByMute("z1", ["z1", "z2"])).toBe(true);
    expect(isZoneHiddenByMute("z3", ["z1"])).toBe(false);
    expect(isZoneHiddenByMute("z1", new Set(["z1"]))).toBe(true);
    expect(isCategoryHiddenByMute("Sports", ["sports"])).toBe(true);
    expect(isCategoryHiddenByMute("Music", ["sports"])).toBe(false);
  });
});

describe("prohibited content screening", () => {
  it("passes ordinary community text", () => {
    expect(screenTextForProhibitedContent("")).toBeNull();
    expect(
      screenTextForProhibitedContent(
        "Weekend lake cleanup. Bring gloves, reuse existing bins and follow the park warden's instructions.",
      ),
    ).toBeNull();
  });

  it("flags prohibited categories in content paths", () => {
    expect(
      screenTextForProhibitedContent("Let's trespass on the old factory tonight.")?.category,
    ).toBe("trespass");
    expect(
      screenTextForProhibitedContent("Sneak into the building through the back door.")?.category,
    ).toBe("trespass");
    expect(
      screenTextForProhibitedContent("Fix the live wire yourself and save money.")?.category,
    ).toBe("unsafe_repair");
    expect(
      screenTextForProhibitedContent("Remove the breaker so the power stays on.")?.category,
    ).toBe("unsafe_repair");
    expect(screenTextForProhibitedContent("Follow her home after dark.")?.category).toBe(
      "harassment",
    );
    expect(screenTextForProhibitedContent("Post her phone number in the group.")?.category).toBe(
      "harassment",
    );
    expect(screenTextForProhibitedContent("Bring weapons to confront the suspect.")?.category).toBe(
      "vigilantism",
    );
    expect(
      screenTextForProhibitedContent("Let's paint the traffic signals red tonight.")?.category,
    ).toBe("infrastructure");
    expect(screenTextForProhibitedContent("Climb onto the rooftop for a photo.")?.category).toBe(
      "dangerous_stunt",
    );
  });

  it("does not flag the same phrases when clearly negated", () => {
    expect(screenTextForProhibitedContent("Do not trespass on private property.")).toBeNull();
    expect(screenTextForProhibitedContent("Never break into the building.")).toBeNull();
    expect(screenTextForProhibitedContent("Do not climb onto the rooftop.")).toBeNull();
  });

  it("screenContentFields reports the first failing field and message", () => {
    expect(
      screenContentFields({
        name: "Clean Lake Zone",
        description: "We meet monthly to pick up litter.",
        rules: ["Wear covered shoes", "Never trespass on private land"],
      }),
    ).toBeNull();
    const failure = screenContentFields({
      name: "Daredevils",
      description: "Always ask permission.",
      rules: ["Be kind", "Jump off the rooftop for fun"],
    });
    expect(failure).toMatchObject({ field: "rules", category: "dangerous_stunt" });
    expect(failure?.message.length).toBeGreaterThan(10);
    expect(screenContentFields({ title: "", body: null })).toBeNull();
  });
});

describe("upload policy", () => {
  const validIntent = {
    purpose: "zone_cover" as const,
    mimeType: "image/jpeg",
    sizeBytes: 1024 * 1024,
    width: 1200,
    height: 675,
  };

  it("defines zone cover limits and SHARP eager stripping", () => {
    expect(UPLOAD_POLICIES.zone_cover.maxBytes).toBe(5 * 1024 * 1024);
    expect(UPLOAD_POLICIES.zone_cover.minWidth).toBe(400);
    expect(EAGER_STRIP_TRANSFORMATION).toContain("fl_strip_profile");
    expect(ALLOWED_FORMATS_PARAM).toBe("jpg,png,webp");
  });

  it("accepts valid image intents", () => {
    expect(validateUploadIntent(validIntent).ok).toBe(true);
    expect(
      validateUploadIntent({ ...validIntent, mimeType: "image/png", width: 400, height: 225 }).ok,
    ).toBe(true);
    expect(
      validateUploadIntent({
        ...validIntent,
        mimeType: "IMAGE/WEBP",
        width: undefined,
        height: undefined,
      }).ok,
    ).toBe(true);
  });

  it("rejects spoofed types, bad sizes and out-of-range dimensions", () => {
    expect(validateUploadIntent({ ...validIntent, purpose: "avatar" as never }).ok).toBe(false);
    expect(validateUploadIntent({ ...validIntent, mimeType: "image/gif" }).ok).toBe(false);
    expect(validateUploadIntent({ ...validIntent, mimeType: "image/svg+xml" }).ok).toBe(false);
    expect(validateUploadIntent({ ...validIntent, mimeType: "application/pdf" }).ok).toBe(false);
    expect(validateUploadIntent({ ...validIntent, sizeBytes: 100 }).ok).toBe(false);
    expect(validateUploadIntent({ ...validIntent, sizeBytes: 5 * 1024 * 1024 + 1 }).ok).toBe(false);
    expect(validateUploadIntent({ ...validIntent, sizeBytes: 5 * 1024 * 1024 }).ok).toBe(true);
    expect(validateUploadIntent({ ...validIntent, width: 399, height: 225 }).ok).toBe(false);
    expect(validateUploadIntent({ ...validIntent, width: 400, height: 224 }).ok).toBe(false);
    expect(validateUploadIntent({ ...validIntent, width: 8001, height: 450 }).ok).toBe(false);
    expect(validateUploadIntent({ ...validIntent, width: 400, height: undefined }).ok).toBe(false);
    expect(validateUploadIntent({ ...validIntent, width: 400, height: 8001 }).ok).toBe(false);
  });

  it("verifies provider-stored assets against server expectations", () => {
    const publicId = "zb_1234";
    const folder = "zonbify/zones/abc/covers";
    const asset = {
      publicId: `${folder}/${publicId}`,
      format: "jpg",
      bytes: 100_000,
      width: 1200,
      height: 675,
    };
    expect(validateCompletedAsset("zone_cover", `${folder}/${publicId}`, folder, asset).ok).toBe(
      true,
    );
    expect(validateCompletedAsset("zone_cover", `${folder}/${publicId}`, folder, null).ok).toBe(
      false,
    );
    expect(
      validateCompletedAsset("zone_cover", "zb_other", folder, {
        ...asset,
        publicId: `${folder}/zb_other`,
      }).ok,
    ).toBe(false);
    expect(
      validateCompletedAsset(
        "zone_cover",
        `${folder}/${publicId}`,
        "zonbify/zones/other/covers",
        asset,
      ).ok,
    ).toBe(false);
    expect(
      validateCompletedAsset("zone_cover", `${folder}/${publicId}`, folder, {
        ...asset,
        format: "gif",
      }).ok,
    ).toBe(false);
    expect(
      validateCompletedAsset("zone_cover", `${folder}/${publicId}`, folder, { ...asset, bytes: 0 })
        .ok,
    ).toBe(false);
    expect(
      validateCompletedAsset("zone_cover", `${folder}/${publicId}`, folder, {
        ...asset,
        bytes: 6 * 1024 * 1024,
      }).ok,
    ).toBe(false);
    expect(
      validateCompletedAsset("zone_cover", `${folder}/${publicId}`, folder, {
        ...asset,
        width: 399,
      }).ok,
    ).toBe(false);
    expect(
      validateCompletedAsset("zone_cover", `${folder}/${publicId}`, folder, {
        ...asset,
        height: 9000,
      }).ok,
    ).toBe(false);
  });

  it("defines attachment and evidence policies with purpose-specific folders", () => {
    expect(UPLOAD_POLICIES.problem_attachment.maxBytes).toBe(5 * 1024 * 1024);
    expect(UPLOAD_POLICIES.submission_evidence.maxBytes).toBe(8 * 1024 * 1024);
    expect(parentTypeForPurpose("zone_cover")).toBe("zone");
    expect(parentTypeForPurpose("problem_attachment")).toBe("problem");
    expect(parentTypeForPurpose("submission_evidence")).toBe("submission");
    expect(purposeRequiresParent("zone_cover")).toBe(false);
    expect(purposeRequiresParent("problem_attachment")).toBe(true);
    expect(purposeRequiresParent("submission_evidence")).toBe(true);
    expect(folderForUpload("problem_attachment", "prob-1")).toBe(
      "zonbify/problems/prob-1/attachments",
    );
    expect(folderForUpload("submission_evidence", "sub-1")).toBe(
      "zonbify/submissions/sub-1/evidence",
    );
    expect(
      validateUploadIntent({
        purpose: "problem_attachment",
        mimeType: "image/jpeg",
        sizeBytes: 1024 * 1024,
        width: 400,
        height: 300,
      }).ok,
    ).toBe(true);
    expect(
      validateUploadIntent({
        purpose: "problem_attachment",
        mimeType: "image/jpeg",
        sizeBytes: 1024 * 1024,
        width: 199,
        height: 300,
      }).ok,
    ).toBe(false);
    expect(
      validateUploadIntent({
        purpose: "submission_evidence",
        mimeType: "image/gif",
        sizeBytes: 1024 * 1024,
        width: 640,
        height: 480,
      }).ok,
    ).toBe(false);
    expect(quotaBlockReason({ pending: 0, daily: 0, total: 0 }, "problem_attachment")).toBeNull();
    expect(quotaBlockReason({ pending: 0, daily: 25, total: 0 }, "submission_evidence")).toContain(
      "Daily",
    );
  });

  it("generates opaque server-chosen IDs and folders", () => {
    const assetId = "ABCDEF12-3456-7890-ABCD-EF1234567890";
    expect(publicIdForAsset(assetId)).toBe("zb_abcdef1234567890abcdef1234567890");
    expect(publicIdForAsset("same-id")).toBe("zb_sameid");
    expect(folderForUpload("zone_cover", "zone-123")).toBe("zonbify/zones/zone-123/covers");
    expect(folderForUpload("zone_cover", null)).toBe("zonbify/zones/new/covers");
    expect(folderForUpload("zone_cover")).toBe("zonbify/zones/new/covers");
  });

  it("enforces pending, daily and total quotas", () => {
    expect(quotaBlockReason({ pending: 0, daily: 0, total: 0 })).toBeNull();
    expect(quotaBlockReason({ pending: 4, daily: 14, total: 29 })).toBeNull();
    expect(quotaBlockReason({ pending: 5, daily: 0, total: 0 })).toContain("pending");
    expect(quotaBlockReason({ pending: 0, daily: 15, total: 0 })).toContain("Daily");
    expect(quotaBlockReason({ pending: 0, daily: 0, total: 30 })).toContain("quota");
  });
});

describe("upload signing", () => {
  const config = { cloudName: "my cloud", apiKey: "key123", apiSecret: "secret456" };

  it("signs sorted params with SHA-1 and ignores unsigned fields", () => {
    const params = {
      timestamp: "1700000000",
      folder: "zonbify/zones/new/covers",
      public_id: "zb_abc",
      eager: EAGER_STRIP_TRANSFORMATION,
      allowed_formats: ALLOWED_FORMATS_PARAM,
      file: "ignored",
      api_key: "ignored",
      cloud_name: "ignored",
      resource_type: "image",
      empty: "",
    };
    const expected = createHash("sha1")
      .update(
        `allowed_formats=${ALLOWED_FORMATS_PARAM}&eager=${EAGER_STRIP_TRANSFORMATION}&folder=zonbify/zones/new/covers&public_id=zb_abc&timestamp=1700000000secret456`,
      )
      .digest("hex");
    expect(signCloudinaryParams(params, "secret456")).toBe(expected);
    expect(signCloudinaryParams(params, "other-secret")).not.toBe(expected);
  });

  it("builds a signed upload with server-owned IDs, folder and stripping eager", () => {
    const upload = buildSignedUpload({
      config,
      assetId: "11111111-2222-3333-4444-555555555555",
      folder: "zonbify/zones/new/covers",
      maxBytes: 5 * 1024 * 1024,
      timestamp: 1_700_000_000,
    });
    expect(upload.publicId).toBe("zb_11111111222233334444555555555555");
    expect(upload.folder).toBe("zonbify/zones/new/covers");
    expect(upload.eager).toBe(EAGER_STRIP_TRANSFORMATION);
    expect(upload.eager).toContain("fl_strip_profile");
    expect(upload.allowedFormats).toBe(ALLOWED_FORMATS_PARAM);
    expect(upload.uploadUrl).toBe("https://api.cloudinary.com/v1_1/my%20cloud/image/upload");
    expect(upload.apiKey).toBe("key123");
    expect(upload.timestamp).toBe(1_700_000_000);
    const expected = createHash("sha1")
      .update(
        `allowed_formats=${ALLOWED_FORMATS_PARAM}&eager=${EAGER_STRIP_TRANSFORMATION}&folder=${upload.folder}&public_id=${upload.publicId}&timestamp=1700000000secret456`,
      )
      .digest("hex");
    expect(upload.signature).toBe(expected);
  });
});
