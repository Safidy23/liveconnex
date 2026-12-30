import { describe, expect, it } from "vitest";
import { chromeIntent, installGuide } from "../lib/install-guide";

describe("installation selon le navigateur", () => {
  const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko)";
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15";

  it("sort des navigateurs intégrés", () => {
    expect(installGuide(`${android} Chrome/120 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/450]`).inApp).toBe("android");
    expect(installGuide(`${iphone} Mobile/15E148 Instagram 300.0`).inApp).toBe("ios");
    expect(installGuide(`${android} Chrome/120 Mobile Safari/537.36`).inApp).toBeUndefined();
  });

  it("adapte les étapes", () => {
    expect(installGuide(`${iphone} Version/18.0 Safari/604.1`).steps[0]).toContain("Partager");
    expect(installGuide("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15", 5).steps[0]).toContain("Partager");
    expect(installGuide("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15").steps[0]).toContain("Fichier");
    expect(installGuide(`${android} SamsungBrowser/25.0 Chrome/121 Mobile Safari/537.36`).steps[0]).toContain("☰");
    expect(installGuide("Mozilla/5.0 (Windows NT 10.0; rv:130.0) Gecko/20100101 Firefox/130.0").steps[1]).toContain("Chrome ou Edge");
  });

  it("construit le lien vers Chrome", () => {
    expect(chromeIntent("https://exemple.test/login?a=1")).toBe("intent://exemple.test/login?a=1#Intent;scheme=https;package=com.android.chrome;end");
  });
});
