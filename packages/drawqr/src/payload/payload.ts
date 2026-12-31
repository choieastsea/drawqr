import { DrawQrError } from "../errors.js";

function invalid(message: string): DrawQrError {
  return new DrawQrError("INVALID_OPTION", message);
}

/** A link, stored exactly as given. It must name its scheme, for example `https://`. */
export function url(link: string): string {
  if (!/^[a-z][a-z0-9+.-]*:/i.test(link) || /\s/.test(link)) {
    throw invalid("url must start with a scheme such as https:// and contain no spaces");
  }
  return link;
}

/** Digits of a phone number, with an optional leading `+`. Spaces, dashes, dots and brackets are dropped. */
function dial(number: string): string {
  const digits = number.replace(/[\s\-().]/g, "");
  if (!/^\+?[0-9*#]+$/.test(digits)) throw invalid("phone number may hold digits, +, * and # only");
  return digits;
}

/** A phone number to call. */
export function tel(number: string): string {
  return `tel:${dial(number)}`;
}

/** A text message to a number, optionally pre-filled. */
export function sms(number: string, message = ""): string {
  return `SMSTO:${dial(number)}:${message}`;
}

/** Optional parts of a `mailto:` link. */
export interface EmailOptions {
  readonly subject?: string;
  readonly body?: string;
}

/** An email to an address, optionally with subject and body. */
export function email(address: string, options: EmailOptions = {}): string {
  if (!/^[^\s@?&]+@[^\s@?&]+$/.test(address)) throw invalid("email address is not valid");
  const query = [
    options.subject === undefined ? "" : `subject=${encodeURIComponent(options.subject)}`,
    options.body === undefined ? "" : `body=${encodeURIComponent(options.body)}`,
  ].filter((part) => part !== "");
  return `mailto:${address}${query.length > 0 ? `?${query.join("&")}` : ""}`;
}

/** A location in decimal degrees. */
export function geo(latitude: number, longitude: number): string {
  if (!(Math.abs(latitude) <= 90) || !(Math.abs(longitude) <= 180)) {
    throw invalid("latitude must be within ±90 and longitude within ±180");
  }
  return `geo:${latitude},${longitude}`;
}

/** A Wi-Fi network to join. */
export interface WifiOptions {
  /** Network name. */
  readonly ssid: string;
  /** Leave out for an open network. Anyone who scans the symbol can read it. */
  readonly password?: string;
  /** Defaults to `"WPA"` when a password is given, `"nopass"` otherwise. */
  readonly security?: "WPA" | "WEP" | "nopass";
  readonly hidden?: boolean;
}

/** Wi-Fi credentials in the form phone cameras offer to join. */
export function wifi(options: WifiOptions): string {
  if (options.ssid === "") throw invalid("ssid must not be empty");
  const security = options.security ?? (options.password ? "WPA" : "nopass");
  if (security !== "nopass" && !options.password) throw invalid(`${security} needs a password`);
  // These characters separate fields, so they are escaped inside values.
  const escaped = (value: string) => value.replace(/([\\;,:"])/g, "\\$1");
  const fields = [`T:${security}`, `S:${escaped(options.ssid)}`];
  if (security !== "nopass") fields.push(`P:${escaped(options.password ?? "")}`);
  if (options.hidden) fields.push("H:true");
  return `WIFI:${fields.join(";")};;`;
}
