import { appBaseUrl } from "@/app/lib/appUrl";
import { checkPaymentReadiness } from "@/app/lib/paymentReadiness";

/**
 * Lets the booking page tell customers up front when online booking is
 * unavailable. Only a boolean is exposed; details go to the server log.
 */
export async function GET(request: Request) {
  const readiness = await checkPaymentReadiness(appBaseUrl(request));
  if (!readiness.ready) {
    console.error("Online payments are NOT ready:\n- " + readiness.problems.join("\n- "));
  }
  return Response.json(
    { ready: readiness.ready },
    { headers: { "Cache-Control": "no-store" } }
  );
}
