import type { Request, Response } from "express";
import { Service } from "typedi";
import { HTTP_STATUS } from "../../constants/http";
import { sendSuccess } from "../../utils/response";
import { ObservationService } from "./observation.service";
import type {
  CreateBloodGlucoseInput,
  CreateBloodPressureInput,
  CreateHeartRateInput,
  CreateTemperatureInput,
  PatchBloodGlucoseInput,
  PatchBloodPressureInput,
  PatchHeartRateInput,
  PatchTemperatureInput,
  UpdateBloodGlucoseInput,
  UpdateBloodPressureInput,
  UpdateHeartRateInput,
  UpdateTemperatureInput,
} from "./observation.types";

/**
 * HTTP layer for /observation - unwraps the request, delegates, sends the
 * envelope. One controller for all four vitals, matching ObservationService.
 *
 * Every handler is an arrow-function class property rather than a method, and
 * that is load-bearing: routes pass these to Express as bare references
 * (asyncHandler(observationController.createBloodPressure, ...)), which
 * detaches them from the instance. A regular method would arrive with `this`
 * undefined and blow up on the first this.observationService access. Arrow
 * properties are bound to the instance at construction, so they survive being
 * passed around.
 *
 * asyncHandler is deliberately not applied here - it wraps each handler at the
 * route registration point instead, keeping the failure message next to the
 * route it describes.
 */
@Service()
export class ObservationController {
  constructor(private readonly observationService: ObservationService) {}

  /**
   * POST /observation/bloodpressure - records a blood pressure panel.
   * The LOINC code and mmHg unit come from constants, never the body.
   * Body validation runs in validateBody middleware on the route.
   */
  createBloodPressure = async (
    req: Request,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.createBloodPressure(
      req.body as CreateBloodPressureInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.CREATED,
      "Blood pressure recorded successfully",
      observation
    );
  };

  /**
   * GET /observation/bloodpressure - searches blood pressure readings with
   * optional patient/encounter and startDate/endDate filters plus
   * _count/_offset pagination. Query validation runs in validateQuery
   * middleware on the route.
   *
   * Scoped to the blood pressure panel code inside the service, so this can
   * never return another vital. Responds 200 with an empty array when nothing
   * matches - never 404.
   */
  getAllBloodPressures = async (
    req: Request,
    res: Response
  ): Promise<Response> => {
    const observations = await this.observationService.getAllBloodPressures(
      req.query
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Blood pressure readings retrieved successfully",
      observations,
      {
        total: observations.bundle.total ?? observations.length, // all matches
        count: observations.length, // this page
      }
    );
  };

  /**
   * GET /observation/bloodpressure/:id - reads a single reading by id.
   * The blank-id guard lives in requireIdParam middleware on the route.
   */
  getBloodPressure = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.getBloodPressureById(
      req.params.id
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Blood pressure retrieved successfully",
      observation
    );
  };

  /**
   * PUT /observation/bloodpressure/:id - replaces a reading's values.
   */
  updateBloodPressure = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.updateBloodPressure(
      req.params.id,
      req.body as UpdateBloodPressureInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Blood pressure updated successfully",
      observation
    );
  };

  /**
   * PATCH /observation/bloodpressure/:id - partially updates a reading.
   * Always marks the reading "corrected"; status is not client-settable here.
   */
  patchBloodPressure = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.patchBloodPressure(
      req.params.id,
      req.body as PatchBloodPressureInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Blood pressure patched successfully",
      observation
    );
  };

  /**
   * POST /observation/heartrate - records a heart rate reading.
   * The LOINC code and /min unit come from constants, never the body.
   */
  createHeartRate = async (req: Request, res: Response): Promise<Response> => {
    const observation = await this.observationService.createHeartRate(
      req.body as CreateHeartRateInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.CREATED,
      "Heart rate recorded successfully",
      observation
    );
  };

  /**
   * GET /observation/heartrate - searches heart rate readings.
   * Scoped to the heart rate code inside the service, so this can never
   * return another vital. Responds 200 with an empty array when nothing
   * matches - never 404.
   */
  getAllHeartRates = async (req: Request, res: Response): Promise<Response> => {
    const observations = await this.observationService.getAllHeartRates(
      req.query
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Heart rate readings retrieved successfully",
      observations,
      {
        total: observations.bundle.total ?? observations.length, // all matches
        count: observations.length, // this page
      }
    );
  };

  /**
   * GET /observation/heartrate/:id - reads a single reading by id.
   */
  getHeartRate = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.getHeartRateById(
      req.params.id
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Heart rate retrieved successfully",
      observation
    );
  };

  /**
   * PUT /observation/heartrate/:id - replaces a reading's value.
   */
  updateHeartRate = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.updateHeartRate(
      req.params.id,
      req.body as UpdateHeartRateInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Heart rate updated successfully",
      observation
    );
  };

  /**
   * PATCH /observation/heartrate/:id - partially updates a reading.
   * Always marks the reading "corrected"; status is not client-settable here.
   */
  patchHeartRate = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.patchHeartRate(
      req.params.id,
      req.body as PatchHeartRateInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Heart rate patched successfully",
      observation
    );
  };

  /**
   * POST /observation/temperature - records a body temperature reading.
   * The LOINC code and Celsius unit come from constants, never the body.
   */
  createTemperature = async (
    req: Request,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.createTemperature(
      req.body as CreateTemperatureInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.CREATED,
      "Temperature recorded successfully",
      observation
    );
  };

  /**
   * GET /observation/temperature - searches body temperature readings.
   * Scoped to the temperature code inside the service, so this can never
   * return another vital. Responds 200 with an empty array when nothing
   * matches - never 404.
   */
  getAllTemperatures = async (
    req: Request,
    res: Response
  ): Promise<Response> => {
    const observations = await this.observationService.getAllTemperatures(
      req.query
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Temperature readings retrieved successfully",
      observations,
      {
        total: observations.bundle.total ?? observations.length, // all matches
        count: observations.length, // this page
      }
    );
  };

  /**
   * GET /observation/temperature/:id - reads a single reading by id.
   */
  getTemperature = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.getTemperatureById(
      req.params.id
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Temperature retrieved successfully",
      observation
    );
  };

  /**
   * PUT /observation/temperature/:id - replaces a reading's value.
   */
  updateTemperature = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.updateTemperature(
      req.params.id,
      req.body as UpdateTemperatureInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Temperature updated successfully",
      observation
    );
  };

  /**
   * PATCH /observation/temperature/:id - partially updates a reading.
   * Always marks the reading "corrected"; status is not client-settable here.
   */
  patchTemperature = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.patchTemperature(
      req.params.id,
      req.body as PatchTemperatureInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Temperature patched successfully",
      observation
    );
  };

  /**
   * POST /observation/bloodglucose - records a blood glucose reading.
   * The LOINC code and mg/dL unit come from constants, never the body.
   */
  createBloodGlucose = async (
    req: Request,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.createBloodGlucose(
      req.body as CreateBloodGlucoseInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.CREATED,
      "Blood glucose recorded successfully",
      observation
    );
  };

  /**
   * GET /observation/bloodglucose - searches blood glucose readings.
   * Scoped to the blood glucose code inside the service, so this can never
   * return another vital. Responds 200 with an empty array when nothing
   * matches - never 404.
   */
  getAllBloodGlucoses = async (
    req: Request,
    res: Response
  ): Promise<Response> => {
    const observations = await this.observationService.getAllBloodGlucoses(
      req.query
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Blood glucose readings retrieved successfully",
      observations,
      {
        total: observations.bundle.total ?? observations.length, // all matches
        count: observations.length, // this page
      }
    );
  };

  /**
   * GET /observation/bloodglucose/:id - reads a single reading by id.
   */
  getBloodGlucose = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.getBloodGlucoseById(
      req.params.id
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Blood glucose retrieved successfully",
      observation
    );
  };

  /**
   * PUT /observation/bloodglucose/:id - replaces a reading's value.
   */
  updateBloodGlucose = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.updateBloodGlucose(
      req.params.id,
      req.body as UpdateBloodGlucoseInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Blood glucose updated successfully",
      observation
    );
  };

  /**
   * PATCH /observation/bloodglucose/:id - partially updates a reading.
   * Always marks the reading "corrected"; status is not client-settable here.
   */
  patchBloodGlucose = async (
    req: Request<{ id: string }>,
    res: Response
  ): Promise<Response> => {
    const observation = await this.observationService.patchBloodGlucose(
      req.params.id,
      req.body as PatchBloodGlucoseInput
    );

    return sendSuccess(
      res,
      HTTP_STATUS.OK,
      "Blood glucose patched successfully",
      observation
    );
  };
}
