const CERTIFICATION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CERTIFICATION_DOCUMENT_PATH =
  /^certifications\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|jpeg|png)$/i;
const SIGNED_URL_TTL_SECONDS = 300;

type CertificationDocument = {
  published: boolean;
  document_path: string | null;
};

export function createCertificationDocumentHandler(dependencies: {
  loadCertification: (id: string) => Promise<CertificationDocument | null>;
  createSignedUrl: (
    path: string,
    expiresIn: number,
    downloadName: string | null,
  ) => Promise<string>;
}) {
  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  const respond = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), {
      status,
      headers: {
        ...corsHeaders,
        "Cache-Control": "no-store",
        "Content-Type": "application/json; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });

  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (request.method !== "POST") return respond(405, { error: "Method not allowed." });

    let body: unknown;
    try {
      const text = await request.text();
      if (text.length > 2048) return respond(413, { error: "Request body too large." });
      body = JSON.parse(text);
    } catch {
      return respond(400, { error: "Invalid request body." });
    }

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body) ||
      Object.keys(body).some((key) => !["certification_id", "download"].includes(key)) ||
      typeof (body as { certification_id?: unknown }).certification_id !== "string" ||
      ((body as { download?: unknown }).download !== undefined &&
        typeof (body as { download?: unknown }).download !== "boolean")
    ) {
      return respond(400, { error: "Invalid certification request." });
    }

    const { certification_id: certificationId, download = false } = body as {
      certification_id: string;
      download?: boolean;
    };
    if (certificationId.length !== 36 || !CERTIFICATION_ID.test(certificationId)) {
      return respond(400, { error: "Invalid certification identifier." });
    }

    try {
      const certification = await dependencies.loadCertification(certificationId);
      if (
        !certification?.published ||
        !certification.document_path ||
        !CERTIFICATION_DOCUMENT_PATH.test(certification.document_path) ||
        certification.document_path.trim() !== certification.document_path ||
        certification.document_path.includes("\\")
      ) {
        return respond(404, { error: "Certificate unavailable." });
      }

      const extension = certification.document_path.split(".").pop();
      const downloadName = download ? `attestation-${certificationId}.${extension}` : null;
      const url = await dependencies.createSignedUrl(
        certification.document_path,
        SIGNED_URL_TTL_SECONDS,
        downloadName,
      );
      return respond(200, { url, expiresIn: SIGNED_URL_TTL_SECONDS });
    } catch (error) {
      console.error(
        "Certification document signing failed",
        error instanceof Error ? error.name : "UnknownError",
      );
      return respond(503, { error: "Certificate service unavailable." });
    }
  };
}
