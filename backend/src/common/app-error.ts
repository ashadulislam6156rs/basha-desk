export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    title: string,
    public readonly detail: string,
    /** ProblemDetails এ বাড়তি field (যেমন duplicate হলে বিদ্যমান রেকর্ডের id)। */
    public readonly extensions: Record<string, unknown> = {},
  ) {
    super(title);
    this.name = "AppError";
  }
}
