import { describe, expect, it } from "vitest";
import { DrawQrError } from "../../src/errors.js";
import * as payload from "../../src/payload/payload.js";

describe("payload", () => {
  it("keeps links as they are and insists on a scheme", () => {
    expect(payload.url("https://example.com/a?b=c#d")).toBe("https://example.com/a?b=c#d");
    expect(payload.url("myapp://open")).toBe("myapp://open");
    expect(() => payload.url("example.com")).toThrow(DrawQrError);
    expect(() => payload.url("https://exa mple.com")).toThrow(DrawQrError);
  });

  it("formats phone numbers and messages", () => {
    expect(payload.tel("+82 (10) 1234-5678")).toBe("tel:+821012345678");
    expect(payload.sms("010-1234-5678", "hi there")).toBe("SMSTO:01012345678:hi there");
    expect(() => payload.tel("call me")).toThrow(DrawQrError);
  });

  it("encodes email subject and body", () => {
    expect(payload.email("a@example.com")).toBe("mailto:a@example.com");
    expect(payload.email("a@example.com", { subject: "Hi & bye", body: "한" })).toBe(
      "mailto:a@example.com?subject=Hi%20%26%20bye&body=%ED%95%9C",
    );
    expect(() => payload.email("not an address")).toThrow(DrawQrError);
  });

  it("checks coordinates", () => {
    expect(payload.geo(37.5665, 126.978)).toBe("geo:37.5665,126.978");
    expect(() => payload.geo(91, 0)).toThrow(DrawQrError);
    expect(() => payload.geo(Number.NaN, 0)).toThrow(DrawQrError);
  });

  it("escapes Wi-Fi fields and picks the security type", () => {
    expect(payload.wifi({ ssid: "Cafe; 2F", password: 'p:a\\s"s,' })).toBe(
      'WIFI:T:WPA;S:Cafe\\; 2F;P:p\\:a\\\\s\\"s\\,;;',
    );
    expect(payload.wifi({ ssid: "open" })).toBe("WIFI:T:nopass;S:open;;");
    expect(payload.wifi({ ssid: "x", password: "12345", security: "WEP", hidden: true })).toBe(
      "WIFI:T:WEP;S:x;P:12345;H:true;;",
    );
    expect(() => payload.wifi({ ssid: "x", security: "WPA" })).toThrow(DrawQrError);
    expect(() => payload.wifi({ ssid: "" })).toThrow(DrawQrError);
  });
});
