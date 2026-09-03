import { Router } from "express";
import { Container } from "typedi";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import { ObservationController } from "./observation.controller";
import {
  validateCreateHeartRateInput,
  validateObservationSearchQuery,
  validatePatchHeartRateInput,
  validateUpdateHeartRateInput,
} from "./observation.service";

const router = Router();

// Resolved once at module load, not per request - Container.get returns the
// same singleton either way, but resolving here keeps it off the hot path.
const observationController = Container.get(ObservationController);

// Sub-mounted at /heartrate in observation.routes.ts, so the full paths are
// /observation/heartrate[...]. The path is the only thing that marks these as
// heart rate - no request body carries a code or unit.
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
// asyncHandler wraps each handler here rather than in the controller, so the
// failure message sits next to the route it describes.
/**
 * @swagger
 * /observation/heartrate:
 *   post:
 *     operationId: createHeartRate
 *     summary: Record a heart rate reading
 *     description: >
 *       Stores a FHIR Observation (LOINC 8867-4) with the reading on
 *       `valueQuantity`. The LOINC code and /min unit are attached
 *       server-side - the body never carries a code, unit or type.
 *     tags: [Heart Rate]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateHeartRateInput'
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
  validateBody(validateCreateHeartRateInput),
  asyncHandler(
    observationController.createHeartRate,
    "Failed to record heart rate"
  )
); // POST  /observation/heartrate
/**
 * @swagger
 * /observation/heartrate:
 *   get:
 *     operationId: getAllHeartRates
 *     summary: Search heart rate readings
 *     description: >
 *       Scoped to LOINC 8867-4 inside the service, so this can never
 *       return another vital. Responds 200 with an empty array when nothing
 *       matches.
 *     tags: [Heart Rate]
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
    observationController.getAllHeartRates,
    "Failed to retrieve heart rate readings"
  )
); // GET   /observation/heartrate
/**
 * @swagger
 * /observation/heartrate/{id}:
 *   get:
 *     operationId: getHeartRate
 *     summary: Get one heart rate reading by id
 *     tags: [Heart Rate]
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
    observationController.getHeartRate,
    "Failed to retrieve heart rate"
  )
); // GET   /observation/heartrate/:id
/**
 * @swagger
 * /observation/heartrate/{id}:
 *   put:
 *     operationId: updateHeartRate
 *     summary: Replace a heart rate reading
 *     description: >
 *       Full replace. Omitting `status` or `effectiveDateTime` carries the
 *       stored value forward rather than resetting it, so a PUT cannot
 *       silently undo a `corrected` marking left by a PATCH.
 *     tags: [Heart Rate]
 *     parameters:
 *       - $ref: '#/components/parameters/ObservationIdPath'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateHeartRateInput'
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
  validateBody(validateUpdateHeartRateInput),
  asyncHandler<{ id: string }>(
    observationController.updateHeartRate,
    "Failed to update heart rate"
  )
); // PUT   /observation/heartrate/:id
/**
 * @swagger
 * /observation/heartrate/{id}:
 *   patch:
 *     operationId: patchHeartRate
 *     summary: Partially update a heart rate reading
 *     description: >
 *       At least one of value or effectiveDateTime is required. Every
 *       successful patch forces `status` to `corrected`; supplying `status`
 *       yourself is rejected as an unsupported field.
 *     tags: [Heart Rate]
 *     parameters:
 *       - $ref: '#/components/parameters/ObservationIdPath'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/PatchHeartRateInput'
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
  validateBody(validatePatchHeartRateInput),
  asyncHandler<{ id: string }>(
    observationController.patchHeartRate,
    "Failed to patch heart rate"
  )
); // PATCH /observation/heartrate/:id

export default router;
