import { Router } from "express";
import { Container } from "typedi";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import { ObservationController } from "./observation.controller";
import {
  validateCreateBloodGlucoseInput,
  validateObservationSearchQuery,
  validatePatchBloodGlucoseInput,
  validateUpdateBloodGlucoseInput,
} from "./observation.service";

const router = Router();

// Resolved once at module load, not per request - Container.get returns the
// same singleton either way, but resolving here keeps it off the hot path.
const observationController = Container.get(ObservationController);

// Sub-mounted at /bloodglucose in observation.routes.ts, so the full paths are
// /observation/bloodglucose[...]. The path is the only thing that marks these
// as blood glucose - no request body carries a code or unit.
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
// asyncHandler wraps each handler here rather than in the controller, so the
// failure message sits next to the route it describes.
/**
 * @swagger
 * /observation/bloodglucose:
 *   post:
 *     operationId: createBloodGlucose
 *     summary: Record a blood glucose reading
 *     description: >
 *       Stores a FHIR Observation (LOINC 2339-0) with the reading on
 *       `valueQuantity`. The LOINC code and mg/dL unit are attached
 *       server-side - the body never carries a code, unit or type.
 *     tags: [Blood Glucose]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateBloodGlucoseInput'
 *     responses:
 *       201:
 *         description: Reading recorded.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SingleValueObservationResponse'
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       429: { $ref: '#/components/responses/TooManyRequests' }
 *       500: { $ref: '#/components/responses/InternalServerError' }
 */
router.post(
  "/",
  validateBody(validateCreateBloodGlucoseInput),
  asyncHandler(
    observationController.createBloodGlucose,
    "Failed to record blood glucose"
  )
); // POST  /observation/bloodglucose
/**
 * @swagger
 * /observation/bloodglucose:
 *   get:
 *     operationId: getAllBloodGlucoses
 *     summary: Search blood glucose readings
 *     description: >
 *       Scoped to LOINC 2339-0 inside the service, so this can never
 *       return another vital. Responds 200 with an empty array when nothing
 *       matches.
 *     tags: [Blood Glucose]
 *     parameters:
 *       - $ref: '#/components/parameters/PatientQuery'
 *       - $ref: '#/components/parameters/EncounterQuery'
 *       - $ref: '#/components/parameters/StartDateQuery'
 *       - $ref: '#/components/parameters/EndDateQuery'
 *       - $ref: '#/components/parameters/CountQuery'
 *       - $ref: '#/components/parameters/OffsetQuery'
 *     responses:
 *       200:
 *         description: Matching readings for the requested page.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SingleValueObservationListResponse'
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       429: { $ref: '#/components/responses/TooManyRequests' }
 *       500: { $ref: '#/components/responses/InternalServerError' }
 */
router.get(
  "/",
  validateQuery(validateObservationSearchQuery),
  asyncHandler(
    observationController.getAllBloodGlucoses,
    "Failed to retrieve blood glucose readings"
  )
); // GET   /observation/bloodglucose
/**
 * @swagger
 * /observation/bloodglucose/{id}:
 *   get:
 *     operationId: getBloodGlucose
 *     summary: Get one blood glucose reading by id
 *     tags: [Blood Glucose]
 *     parameters:
 *       - $ref: '#/components/parameters/ObservationIdPath'
 *     responses:
 *       200:
 *         description: The matching reading.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SingleValueObservationResponse'
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       429: { $ref: '#/components/responses/TooManyRequests' }
 *       500: { $ref: '#/components/responses/InternalServerError' }
 */
router.get(
  "/:id",
  requireIdParam,
  asyncHandler<{ id: string }>(
    observationController.getBloodGlucose,
    "Failed to retrieve blood glucose"
  )
); // GET   /observation/bloodglucose/:id
/**
 * @swagger
 * /observation/bloodglucose/{id}:
 *   put:
 *     operationId: updateBloodGlucose
 *     summary: Replace a blood glucose reading
 *     description: >
 *       Full replace. Omitting `status` or `effectiveDateTime` carries the
 *       stored value forward rather than resetting it, so a PUT cannot
 *       silently undo a `corrected` marking left by a PATCH.
 *     tags: [Blood Glucose]
 *     parameters:
 *       - $ref: '#/components/parameters/ObservationIdPath'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateBloodGlucoseInput'
 *     responses:
 *       200:
 *         description: The reading at its new version.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SingleValueObservationResponse'
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       429: { $ref: '#/components/responses/TooManyRequests' }
 *       500: { $ref: '#/components/responses/InternalServerError' }
 */
router.put(
  "/:id",
  requireIdParam,
  validateBody(validateUpdateBloodGlucoseInput),
  asyncHandler<{ id: string }>(
    observationController.updateBloodGlucose,
    "Failed to update blood glucose"
  )
); // PUT   /observation/bloodglucose/:id
/**
 * @swagger
 * /observation/bloodglucose/{id}:
 *   patch:
 *     operationId: patchBloodGlucose
 *     summary: Partially update a blood glucose reading
 *     description: >
 *       At least one of value or effectiveDateTime is required. Every
 *       successful patch forces `status` to `corrected`; supplying `status`
 *       yourself is rejected as an unsupported field.
 *     tags: [Blood Glucose]
 *     parameters:
 *       - $ref: '#/components/parameters/ObservationIdPath'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/PatchBloodGlucoseInput'
 *     responses:
 *       200:
 *         description: The reading at its new version, marked corrected.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/SingleValueObservationResponse'
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       429: { $ref: '#/components/responses/TooManyRequests' }
 *       500: { $ref: '#/components/responses/InternalServerError' }
 */
router.patch(
  "/:id",
  requireIdParam,
  validateBody(validatePatchBloodGlucoseInput),
  asyncHandler<{ id: string }>(
    observationController.patchBloodGlucose,
    "Failed to patch blood glucose"
  )
); // PATCH /observation/bloodglucose/:id

export default router;
