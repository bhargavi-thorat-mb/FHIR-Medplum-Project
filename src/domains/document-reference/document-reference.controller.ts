import type { Request, Response } from "express";
import { Service } from "typedi";
import { HTTP_STATUS } from "../../constants/http";
import { sendSuccess } from "../../utils/response";
import { DocumentReferenceService } from "./document-reference.service";
import type {
  CreateDocumentReferenceInput,
  PatchDocumentReferenceInput,
  UpdateDocumentReferenceInput,
} from "./document-reference.types";

/**
 * HTTP layer for /document-references - unwraps the request, delegates, sends
 * the envelope. Except for downloadDocumentFile, which sends the file itself.
 *
 * Every handler is an arrow-function class property rather than a method, and
 * that is load-bearing: routes pass these to Express as bare references
 * (asyncHandler(documentReferenceController.createDocumentReference, ...)),
 * which detaches them from the instance. A regular method would arrive with
 * `this` undefined and blow up on the first this.documentReferenceService
 * access. Arrow properties are bound to the instance at construction, so they
 * survive being passed around.
 *
 * asyncHandler is deliberately not applied here - it wraps each handler at the
 * route registration point instead, keeping the failure message next to the
 * route it describes.
 */
@Service()
export class DocumentReferenceController {
  constructor(
    private readonly documentReferenceService: DocumentReferenceService
  ) {}

  /**
   * POST /document-references - uploads the base64 file as a Binary, then
   * creates a DocumentReference pointing at it.
   * Body validation runs in validateBody middleware on the route.
   */
  createDocumentReference = async (
    req: Request,
    res: Response
  ): Promise<Response> => {
    const { documentReference, binaryId } =
      await this.documentReferenceService.createDocumentReference(
        req.body as CreateDocumentReferenceInput
      );

    return sendSuccess(
      res,
      HTTP_STATUS.CREATED,
      "Document reference created successfully",
      documentReference,
      { binaryId } // surfaced separately for convenience
    );
  };

  /**
   * GET /document-references - searches by encounter and/or patient, with
   * _count/_offset pagination. Query validation runs in validateQuery
   * middleware on the route.
   *
   * Same envelope as the other list endpoints: `data` holds a plain array,
   * with `total` (all matches) and `count` (this page) alongside it.
   * Responds 200 with an empty array when nothing matches - never 404.
   */
  getAllDocumentReferences = async (
    req: Request,
    res: Response
  ): Promise<Response> => {
    const documents =
      await this.documentReferenceService.getAllDocumentReferences(req.query);

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Document references retrieved successfully",
      documents,
      {
        total: documents.bundle.total ?? documents.length, // all matches
        count: documents.length, // this page
      }
    );
  };

  /**
   * GET /document-references/:id - reads a single DocumentReference by id.
   * The blank-id guard lives in requireIdParam middleware on the route.
   */
  getDocumentReference = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const documentReference =
      await this.documentReferenceService.getDocumentReferenceById(
        req.params.id
      );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Document reference retrieved successfully",
      documentReference
    );
  };

  /**
   * PUT /document-references/:id - replaces the document's metadata.
   *
   * Metadata only: no file is re-uploaded, so the stored Binary and the
   * attachment pointing at it survive untouched. Body validation runs in
   * validateBody middleware on the route, the id guard in requireIdParam.
   */
  updateDocumentReference = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const documentReference =
      await this.documentReferenceService.updateDocumentReference(
        req.params.id,
        req.body as UpdateDocumentReferenceInput
      );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Document reference updated successfully",
      documentReference
    );
  };

  /**
   * PATCH /document-references/:id - partially updates the document's metadata.
   *
   * Accepts a flat body; the translation into RFC6902 operations happens in
   * the service so FHIR paths never reach the HTTP layer.
   */
  patchDocumentReference = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const documentReference =
      await this.documentReferenceService.patchDocumentReference(
        req.params.id,
        req.body as PatchDocumentReferenceInput
      );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Document reference patched successfully",
      documentReference
    );
  };

  /**
   * GET /document-references/:id/download - resolves the Binary behind the
   * document and returns the raw file bytes with the recorded Content-Type.
   * Unlike the other handlers this responds with the file itself, not JSON.
   */
  downloadDocumentFile = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const { buffer, contentType, filename } =
      await this.documentReferenceService.downloadDocumentFile(req.params.id);

    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Length", buffer.length);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(filename)}"`
    );

    return res.status(HTTP_STATUS.OK).send(buffer);
  };
}
