import { AxiosError } from "axios";

type ProblemDetails = {
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  requestId?: string;
  errors?: Array<{ path: string; code: string; message: string }>;
  /** বাড়তি field, যেমন duplicate হলে existingRenterId */
  [extension: string]: unknown;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly fields: ProblemDetails["errors"];
  readonly problem: ProblemDetails;

  constructor(problem: ProblemDetails) {
    super(problem.detail ?? problem.title ?? "The request could not be completed.");
    this.name = "ApiError";
    this.status = problem.status ?? 0;
    this.code = problem.code ?? "ERR_API";
    this.requestId = problem.requestId;
    this.fields = problem.errors;
    this.problem = problem;
  }
}

export function toApiError(error: unknown) {
  if (error instanceof ApiError) return error;

  if (error instanceof AxiosError) {
    const problem = error.response?.data as ProblemDetails | undefined;
    return new ApiError({
      ...(problem && typeof problem === "object" ? problem : {}),
      status: error.response?.status,
      detail: problem?.detail ?? error.message,
      code: problem?.code,
      requestId: problem?.requestId,
      errors: problem?.errors,
    });
  }

  return new ApiError({ detail: "An unexpected request error occurred." });
}
