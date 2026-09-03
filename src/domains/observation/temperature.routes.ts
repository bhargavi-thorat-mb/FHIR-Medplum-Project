import { Router } from "express";
import { Container } from "typedi";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import { ObservationController } from "./observation.controller";
import {
  validateCreateTemperatureInput,
  validateObservationSearchQuery,
  validatePatchTemperatureInput,
  validateUpdateTemperatureInput,
} from "./observation.service";

const router = Router();

// Resolved once at module load, not per request - Container.get returns the
// same singleton either way, but resolving here keeps it off the hot path.
const observationController = Container.get(ObservationController);

// Sub-mounted at /temperature in observation.routes.ts, so the full paths are
// /observation/temperature[...]. The path is the only thing that marks these
// as body temperature - no request body carries a code or unit.
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
// asyncHandler wraps each handler here rather than in the controller, so the
// failure message sits next to the route it describes.
/**
 * @swagger
 * /observation/temperature:
 *   post:
 *     operationId: createTemperature
 *     summary: Record a body temperature reading
 *     description: >
 *       Stores a FHIR Observation (LOINC 8310-5) with the reading on
 *       `valueQuantity`. The LOINC code and Cel unit are attached
 *       server-side - the body never carries a code, unit or type.
 *     tags: [Temperature]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateTemperatureInput'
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
  validateBody(validateCreateTemperatureInput),
  asyncHandler(
    observationController.createTemperature,
    "Failed to record temperature"
  )
); // POST  /observation/temperature
/**
 * @swagger
 * /observation/temperature:
 *   get:
 *     operationId: getAllTemperatures
 *     summary: Search temperature readings
 *     description: >
 *       Scoped to LOINC 8310-5 inside the service, so this can never
 *       return another vital. Responds 200 with an empty array when nothing
 *       matches.
 *     tags: [Temperature]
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
    observationController.getAllTemperatures,
    "Failed to retrieve temperature readings"
  )
); // GET   /observation/temperature
/**
 * @swagger
 * /observation/temperature/{id}:
 *   get:
 *     operationId: getTemperature
 *     summary: Get one body temperature reading by id
 *     tags: [Temperature]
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
    observationController.getTemperature,
    "Failed to retrieve temperature"
  )
); // GET   /observation/temperature/:id
/**
 * @swagger
 * /observation/temperature/{id}:
 *   put:
 *     operationId: updateTemperature
 *     summary: Replace a body temperature reading
 *     description: >
 *       Full replace. Omitting `status` or `effectiveDateTime` carries the
 *       stored value forward rather than resetting it, so a PUT cannot
 *       silently undo a `corrected` marking left by a PATCH.
 *     tags: [Temperature]
 *     parameters:
 *       - $ref: '#/components/parameters/ObservationIdPath'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateTemperatureInput'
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
  validateBody(validateUpdateTemperatureInput),
  asyncHandler<{ id: string }>(
    observationController.updateTemperature,
    "Failed to update temperature"
  )
); // PUT   /observation/temperature/:id
/**
 * @swagger
 * /observation/temperature/{id}:
 *   patch:
 *     operationId: patchTemperature
 *     summary: Partially update a body temperature reading
 *     description: >
 *       At least one of value or effectiveDateTime is required. Every
 *       successful patch forces `status` to `corrected`; supplying `status`
 *       yourself is rejected as an unsupported field.
 *     tags: [Temperature]
 *     parameters:
 *       - $ref: '#/components/parameters/ObservationIdPath'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/PatchTemperatureInput'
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
  validateBody(validatePatchTemperatureInput),
  asyncHandler<{ id: string }>(
    observationController.patchTemperature,
    "Failed to patch temperature"
  )
); // PATCH /observation/temperature/:id

export default router;
