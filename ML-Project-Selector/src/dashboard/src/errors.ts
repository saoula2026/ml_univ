export type ErrorCode = "network" | "timeout" | "notFound" | "server" | "validation" | "encoding" | "fileType" | "fileMissing" | "targetMissing" | "staleJob" | "response" | "cancelled" | "unknown";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly field?: "file" | "target";
  readonly details?: unknown;
  constructor(code: ErrorCode, field?: "file" | "target", details?: unknown) {
    super(code);
    this.code=code;this.field=field;this.details=details;
    this.name = "AppError";
  }
}

export function classifyError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof Error && error.name === "AbortError") return new AppError("cancelled", undefined, error);
  return new AppError("unknown", undefined, error);
}

const messages: Record<ErrorCode, [string, string]> = {
  network: ["The local service could not be reached. Start the API and check the dashboard connection.", "تعذّر الاتصال بالخدمة المحلية. شغّل واجهة API وتحقق من اتصال لوحة التحكم."],
  timeout: ["The request took too long. Check that the API is running, then try again.", "استغرق الطلب وقتاً طويلاً. تحقق من تشغيل API ثم أعد المحاولة."],
  notFound: ["This job or API endpoint is no longer available. Refresh the page or restart the local API.", "لم تعد المهمة أو واجهة API متاحة. حدّث الصفحة أو أعد تشغيل API المحلية."],
  server: ["The service could not complete this request. Try again; if it continues, check the local API logs.", "تعذّر على الخدمة إكمال الطلب. أعد المحاولة، وإن استمرت المشكلة فتحقق من سجل API المحلي."],
  validation: ["Some settings are not valid. Review the highlighted field and try again.", "بعض الإعدادات غير صالحة. راجع الحقل المحدد ثم أعد المحاولة."],
  encoding: ["This CSV could not be read. Save it as UTF-8 CSV and choose it again.", "تعذّرت قراءة الملف. احفظه بصيغة CSV بترميز UTF-8 ثم اختره مجدداً."],
  fileType: ["Choose a .csv file to continue.", "اختر ملفاً بامتداد ‎.csv للمتابعة."],
  fileMissing: ["Choose a CSV file first.", "اختر ملف CSV أولاً."],
  targetMissing: ["Choose a target column, or select clustering.", "اختر عمود الهدف أو حدّد التجميع."],
  staleJob: ["This job is no longer available. Start a new benchmark from the selected file.", "لم تعد هذه المهمة متاحة. ابدأ مقارنة جديدة بالملف المحدد."],
  response: ["The service returned an unreadable response. Check the API connection and try again.", "أعادت الخدمة استجابة غير قابلة للقراءة. تحقق من اتصال API ثم أعد المحاولة."],
  cancelled: ["The request was cancelled. You can try again.", "أُلغي الطلب. يمكنك إعادة المحاولة."],
  unknown: ["Something went wrong. Try again; if it continues, check the local API logs.", "حدث خطأ غير متوقع. أعد المحاولة، وإن استمر فتحقق من سجل API المحلي."],
};

export function errorMessage(error: unknown, arabic: boolean): string {
  const safe = classifyError(error);
  return messages[safe.code][arabic ? 1 : 0];
}

export function validationField(error: unknown): "file" | "target" | undefined {
  return classifyError(error).field;
}
