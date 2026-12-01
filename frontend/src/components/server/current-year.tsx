import { cacheLife } from "next/cache";

/**
 * বর্তমান সাল। cacheComponents এ prerender এর সময় new Date() সরাসরি চলে না,
 * তাই cache করা হিসাব (দিনে একবার নবায়ন)।
 */
export async function CurrentYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}
