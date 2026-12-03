import { describe, expect, it, vi } from "vitest";
import {
  classifyDraftLoadFailure,
  publishDraft,
  type DraftForPublication,
  type DraftImageForPublication,
  type PublicationAdapter,
  type PublicationReceipt,
} from "../../supabase/functions/publish-project-draft/core.ts";
import { createPublishProjectDraftHandler } from "../../supabase/functions/publish-project-draft/handler.ts";

const adminId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const draftId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const imageId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const privateCover = `${adminId}/${draftId}/1764000000000-abcdef.png`;
const privateImage = `${adminId}/${draftId}/1764000000001-123abc.webp`;
const receipt: PublicationReceipt = {
  request_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  draft_id: draftId,
  draft_version: 3,
  project_id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  project_slug: "portfolio-project",
  published_by: adminId,
  published_at: "2026-12-02T15:00:00.000Z",
};

describe("draft load error classification", () => {
  it("reports a PGRST116 zero-row response as a missing draft", () => {
    const failure = classifyDraftLoadFailure(
      {
        code: "PGRST116",
        message: "JSON object requested, multiple (or no) rows returned",
        details: "The result contains 0 rows",
      },
      false,
    );

    expect(failure.kind).toBe("not_found");
    expect(failure.message).toBe("The project draft was not found.");
    expect(failure.diagnostic).toEqual({
      code: "PGRST116",
      message: "JSON object requested, multiple (or no) rows returned",
      details: "The result contains 0 rows",
    });
  });

  it("distinguishes a PGRST116 response containing multiple rows", () => {
    const failure = classifyDraftLoadFailure(
      {
        code: "PGRST116",
        message: "JSON object requested, multiple (or no) rows returned",
        details: "The result contains 2 rows",
      },
      false,
    );

    expect(failure.kind).toBe("row_count");
    expect(failure.message).toBe("The project draft lookup did not return exactly one row.");
  });

  it("reports database errors separately and redacts sensitive diagnostics", () => {
    const failure = classifyDraftLoadFailure(
      {
        code: "42703",
        message: `Unknown column ${draftId}; Bearer eyJheader.eyJpayload.eyJsignature`,
        details: `Request https://private.example.test/path?token=secret for ${draftId}`,
      },
      false,
    );

    expect(failure.kind).toBe("database_error");
    expect(failure.message).toBe(
      "The project draft could not be loaded due to a database or configuration error.",
    );
    expect(failure.diagnostic).toEqual({
      code: "42703",
      message: "Unknown column [redacted-id]; Bearer [redacted]",
      details: "Request [redacted-url] for [redacted-id]",
    });
  });
});

const draft: DraftForPublication = {
  id: draftId,
  project_id: null,
  created_by: adminId,
  draft_version: 3,
  cover_source: "private",
  cover_url: null,
  cover_private_path: privateCover,
};

function createAdapter(
  options: {
    draft?: DraftForPublication;
    images?: DraftImageForPublication[];
    copyError?: Error;
  } = {},
): PublicationAdapter & {
  copyPrivateAsset: ReturnType<typeof vi.fn>;
  publish: ReturnType<typeof vi.fn>;
} {
  return {
    loadDraft: vi.fn(async () => ({
      draft: options.draft ?? draft,
      images: options.images ?? [],
      projectSlug: "portfolio-project",
    })),
    copyPrivateAsset: vi.fn(async (_source: string, target: string) => {
      if (options.copyError) throw options.copyError;
      return `https://example.supabase.co/storage/v1/object/public/portfolio-images/${target}`;
    }),
    publish: vi.fn(async () => receipt),
  };
}

describe("publishDraft", () => {
  it("copies private assets to stable public paths and sends one atomic manifest", async () => {
    const adapter = createAdapter({
      images: [
        {
          id: imageId,
          source_kind: "private",
          published_image_id: null,
          private_path: privateImage,
          external_url: null,
        },
        {
          id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
          source_kind: "published",
          published_image_id: "11111111-1111-4111-8111-111111111111",
          private_path: null,
          external_url: null,
        },
        {
          id: "22222222-2222-4222-8222-222222222222",
          source_kind: "external",
          published_image_id: null,
          private_path: null,
          external_url: "https://images.example.test/photo.jpg",
        },
      ],
    });

    await publishDraft(adapter, draftId, adminId);

    expect(adapter.copyPrivateAsset).toHaveBeenNthCalledWith(
      1,
      privateCover,
      `project-publications/${draftId}/3/cover`,
    );
    expect(adapter.copyPrivateAsset).toHaveBeenNthCalledWith(
      2,
      privateImage,
      `project-publications/${draftId}/3/gallery/${imageId}`,
    );
    expect(adapter.publish).toHaveBeenCalledWith(
      draftId,
      adminId,
      3,
      expect.arrayContaining([
        expect.objectContaining({ kind: "cover", source_path: privateCover }),
        expect.objectContaining({
          kind: "gallery",
          draft_image_id: imageId,
          source_path: privateImage,
        }),
      ]),
    );
    expect(adapter.copyPrivateAsset).toHaveBeenCalledTimes(2);
  });

  it("uses the same copy paths when a failed transaction is retried", async () => {
    const adapter = createAdapter();

    await publishDraft(adapter, draftId, adminId);
    await publishDraft(adapter, draftId, adminId);

    expect(adapter.copyPrivateAsset.mock.calls[0]).toEqual(adapter.copyPrivateAsset.mock.calls[1]);
    expect(adapter.publish).toHaveBeenCalledTimes(2);
  });

  it("refuses private paths belonging to a different draft before copying", async () => {
    const adapter = createAdapter({
      draft: {
        ...draft,
        cover_private_path: `${adminId}/99999999-9999-4999-8999-999999999999/x.png`,
      },
    });

    await expect(publishDraft(adapter, draftId, adminId)).rejects.toThrow(
      "A private image path does not match this administrator and draft.",
    );
    expect(adapter.copyPrivateAsset).not.toHaveBeenCalled();
    expect(adapter.publish).not.toHaveBeenCalled();
  });

  it("does not commit database publication if any private copy fails", async () => {
    const adapter = createAdapter({ copyError: new Error("storage unavailable") });

    await expect(publishDraft(adapter, draftId, adminId)).rejects.toThrow("storage unavailable");
    expect(adapter.publish).not.toHaveBeenCalled();
  });

  it("validates administrator access before creating a publication adapter", async () => {
    const createAdapterSpy = vi.fn(async () => createAdapter());
    const handler = createPublishProjectDraftHandler({
      authenticate: vi.fn(async () => ({
        ok: false as const,
        error: "Administrator access required.",
        status: 403,
      })),
      createAdapter: createAdapterSpy,
    });

    const response = await handler(
      new Request("https://example.test/functions/v1/publish-project-draft", {
        method: "POST",
        body: JSON.stringify({ draft_id: draftId }),
      }),
    );

    expect(response.status).toBe(403);
    expect(createAdapterSpy).not.toHaveBeenCalled();
  });
});
