import { Router } from "express";
import { Container } from "typedi";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requireIdParam } from "../../middleware/requireIdParam";
import { validateBody } from "../../middleware/validateBody";
import { validateQuery } from "../../middleware/validateQuery";
import { ObservationController } from "./observation.controller";
import {
  validateCreateBloodPressureInput,
  validateObservationSearchQuery,
  validatePatchBloodPressureInput,
  validateUpdateBloodPressureInput,
} from "./observation.service";

const router = Router();

// Resolved once at module load, not per request - Container.get returns the
// same singleton either way, but resolving here keeps it off the hot path.
const observationController = Container.get(ObservationController);

// Sub-mounted at /bloodpressure in observation.routes.ts, so the full paths
// are /observation/bloodpressure[...]. The path is the only thing that marks
// these as blood pressure - no request body carries a code or unit.
// "/" and "/:id" match different segment counts, so they cannot shadow each
// other - but the list route is declared first by convention.
// Validation runs as middleware so controllers hold only orchestration.
// asyncHandler wraps each handler here rather than in the controller, so the
// failure message sits next to the route it describes.
/**
 * @swagger
 * /observation/bloodpressure:
 *   post:
 *     operationId: createBloodPressure
 *     summary: Record a blood pressure reading
 *     description: >
 *       Stores a FHIR Observation panel (LOINC 85354-9) with systolic and
 *       diastolic in `component`. The LOINC code and mm[Hg] unit are attached
 *       server-side - the body never carries a code, unit or type.
 *     tags: [Blood Pressure]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateBloodPressureInput'
 *     responses:
 *       201:
 *         description: Reading recorded.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BloodPressureObservationResponse'
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       429: { $ref: '#/components/responses/TooManyRequests' }
 *       500: { $ref: '#/components/responses/InternalServerError' }
 */
router.post(
  "/",
  validateBody(validateCreateBloodPressureInput),
  asyncHandler(
    observationController.createBloodPressure,
    "Failed to record blood pressure"
  )
); // POST  /observation/bloodpressure
/**
 * @swagger
 * /observation/bloodpressure:
 *   get:
 *     operationId: getAllBloodPressures
 *     summary: Search blood pressure readings
 *     description: >
 *       Scoped to LOINC 85354-9 inside the service, so this can never return
 *       another vital. Responds 200 with an empty array when nothing matches.
 *     tags: [Blood Pressure]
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
 *               $ref: '#/components/schemas/BloodPressureObservationListResponse'
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       429: { $ref: '#/components/responses/TooManyRequests' }
 *       500: { $ref: '#/components/responses/InternalServerError' }
 */
router.get(
  "/",
  validateQuery(validateObservationSearchQuery),
  asyncHandler(
    observationController.getAllBloodPressures,
    "Failed to retrieve blood pressure readings"
  )
); // GET   /observation/bloodpressure
/**
 * @swagger
 * /observation/bloodpressure/{id}:
 *   get:
 *     operationId: getBloodPressure
 *     summary: Get one blood pressure reading by id
 *     tags: [Blood Pressure]
 *     parameters:
 *       - $ref: '#/components/parameters/ObservationIdPath'
 *     responses:
 *       200:
 *         description: The matching reading.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BloodPressureObservationResponse'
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
    observationController.getBloodPressure,
    "Failed to retrieve blood pressure"
  )
); // GET   /observation/bloodpressure/:id
/**
 * @swagger
 * /observation/bloodpressure/{id}:
 *   put:
 *     operationId: updateBloodPressure
 *     summary: Replace a blood pressure reading
 *     description: >
 *       Full replace. Omitting `status` or `effectiveDateTime` carries the
 *       stored value forward rather than resetting it, so a PUT cannot
 *       silently undo a `corrected` marking left by a PATCH.
 *     tags: [Blood Pressure]
 *     parameters:
 *       - $ref: '#/components/parameters/ObservationIdPath'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateBloodPressureInput'
 *     responses:
 *       200:
 *         description: The reading at its new version.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BloodPressureObservationResponse'
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       429: { $ref: '#/components/responses/TooManyRequests' }
 *       500: { $ref: '#/components/responses/InternalServerError' }
 */
router.put(
  "/:id",
  requireIdParam,
  validateBody(validateUpdateBloodPressureInput),
  asyncHandler<{ id: string }>(
    observationController.updateBloodPressure,
    "Failed to update blood pressure"
  )
); // PUT   /observation/bloodpressure/:id
/**
 * @swagger
 * /observation/bloodpressure/{id}:
 *   patch:
 *     operationId: patchBloodPressure
 *     summary: Partially update a blood pressure reading
 *     description: >
 *       At least one of systolic, diastolic or effectiveDateTime is required.
 *       Every successful patch forces `status` to `corrected`; supplying
 *       `status` yourself is rejected as an unsupported field.
 *     tags: [Blood Pressure]
 *     parameters:
 *       - $ref: '#/components/parameters/ObservationIdPath'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/PatchBloodPressureInput'
 *     responses:
 *       200:
 *         description: The reading at its new version, marked corrected.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/BloodPressureObservationResponse'
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       429: { $ref: '#/components/responses/TooManyRequests' }
 *       500: { $ref: '#/components/responses/InternalServerError' }
 */
router.patch(
  "/:id",
  requireIdParam,
  validateBody(validatePatchBloodPressureInput),
  asyncHandler<{ id: string }>(
    observationController.patchBloodPressure,
    "Failed to patch blood pressure"
  )
); // PATCH /observation/bloodpressure/:id

export default router;
