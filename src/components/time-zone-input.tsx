"use client";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";

/** Hidden field carrying the device's IANA timezone, so "today" is the learner's today. */
export function TimeZoneInput() {
  // Empty on the server, the device's zone after hydration.
  const tz = useSyncExternalStore(subscribe, deviceTimeZone, () => "");
  return <input type="hidden" name="timeZone" value={tz} />;
}
