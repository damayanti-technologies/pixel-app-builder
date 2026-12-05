import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import ipaddr from "ipaddr.js";
import { Parser } from "htmlparser2";
import {
  normalizeWebsite,
  type WebsiteInfo,
} from "@appdock/contracts/settings";

export function publicAddress(address: string) {
  if (!ipaddr.IPv4.isValid(address)) return false;
  const ip = ipaddr.IPv4.parse(address);
  return (
    address !== "168.63.129.16" &&
    ip.range() === "unicast" &&
    !ip.match(ipaddr.IPv4.parse("198.18.0.0"), 15)
  );
}

async function readPage(
  url: URL,
  signal: AbortSignal,
  userAgent = "AppDock metadata inspector",
) {
  const addresses = await lookup(url.hostname, { family: 4, all: true });
  if (!addresses.length || addresses.some((a) => !publicAddress(a.address)))
    throw Error("Blocked destination");
  signal.throwIfAborted();
  // Connect to the checked address; preserve the original Host header and TLS hostname.
  const request = url.protocol === "https:" ? https.request : http.request;
  return new Promise<{
    status: number;
    headers: http.IncomingHttpHeaders;
    html: string;
  }>((resolve, reject) => {
    const req = request(
      url,
      {
        agent: false,
        ...(url.protocol === "https:" ? { rejectUnauthorized: true } : {}),
        signal,
        family: 4,
        lookup: (_h, _o, cb) => cb(null, addresses[0].address, 4),
        headers: {
          Accept: "text/html",
          "Accept-Encoding": "identity",
          "User-Agent": userAgent,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let bytes = 0;
        const finish = () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            html: Buffer.concat(chunks).toString("utf8"),
          });
        if (
          res.statusCode !== 200 ||
          !res.headers["content-type"]?.toLowerCase().includes("text/html")
        ) {
          finish();
          res.destroy();
          return;
        }
        res.on("error", reject);
        res.on("data", (chunk: Buffer) => {
          const part = chunk.subarray(0, 131072 - bytes);
          chunks.push(part);
          bytes += part.length;
          if (bytes === 131072) {
            finish();
            res.destroy();
          }
        });
        res.on("end", finish);
      },
    );
    req.on("error", reject);
    req.end();
  });
}
export async function inspectWebsite(input: string): Promise<WebsiteInfo> {
  let url = new URL(normalizeWebsite(input));
  const signal = AbortSignal.timeout(6500);
  for (let hops = 0; hops < 4; hops++) {
    const { status, headers, html } = await Promise.race([
      readPage(url, signal),
      new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(Error("Timeout")), {
          once: true,
        }),
      ),
    ]);
    if ([301, 302, 303, 307, 308].includes(status) && headers.location) {
      url = new URL(normalizeWebsite(new URL(headers.location, url).href));
      continue;
    }
    return describePage(url, status, headers, html);
  }
  throw Error("Too many redirects");
}

export function describePage(
  url: URL,
  status: number,
  headers: http.IncomingHttpHeaders,
  html: string,
): WebsiteInfo {
  let title = "",
    description = "",
    favicon = "",
    inTitle = false,
    restricted = Boolean(
      headers["x-frame-options"] || headers["content-security-policy"],
    );
  const parser = new Parser({
    onopentag(name, a) {
      if (name === "title") inTitle = true;
      if (name === "meta" && a.name?.toLowerCase() === "description")
        description = (a.content ?? "").slice(0, 500);
      if (
        name === "meta" &&
        a["http-equiv"]?.toLowerCase() === "content-security-policy"
      )
        restricted = true;
      if (
        name === "link" &&
        a.rel?.toLowerCase().split(/\s+/).includes("icon") &&
        a.href
      ) {
        try {
          favicon = normalizeWebsite(new URL(a.href, url).href);
        } catch {
          /* Ignore unsafe icon URLs. */
        }
      }
    },
    ontext(s) {
      if (inTitle) title = (title + s).slice(0, 180);
    },
    onclosetag(n) {
      if (n === "title") inTitle = false;
    },
  });
  parser.end(html);
  return {
    title: title.trim(),
    description,
    favicon,
    url: url.href,
    available: status >= 200 && status < 300,
    embeddable:
      status === 200 && !!html && !restricted && url.protocol === "https:",
  };
}

type PageReader = typeof readPage;
import type { Results } from "@appdock/contracts/quality";
export async function websiteQuality(
  input: string,
  reader: PageReader = readPage,
): Promise<Results> {
  const result: Results = {};
  const controller = AbortSignal.timeout(7200);
  const deadline = new Promise<never>((_, reject) =>
    controller.addEventListener("abort", () => reject(Error("Timeout")), {
      once: true,
    }),
  );
  try {
    const home = new URL(normalizeWebsite(input));
    let current = home;
    const seen = new Set<string>();
    for (let hop = 0; hop <= 4; hop++) {
      if (
        current.protocol !== "https:" ||
        current.origin !== home.origin ||
        seen.has(current.href)
      ) {
        result.redirects = "Failed";
        return result;
      }
      seen.add(current.href);
      const { status, headers, html } = await Promise.race([
        reader(
          current,
          controller,
          "Mozilla/5.0 (Linux; Android 15; Mobile; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36",
        ),
        deadline,
      ]);
      result.tls = "Passed";
      if ([301, 302, 303, 307, 308].includes(status)) {
        if (!headers.location || hop === 4) {
          result.redirects = "Failed";
          return result;
        }
        try {
          current = new URL(
            normalizeWebsite(new URL(headers.location, current).href),
          );
          current.hash = "";
        } catch {
          result.redirects = "Failed";
          return result;
        }
        continue;
      }
      result.redirects = "Passed";
      result.connection = status === 200 && !!html.trim() ? "Passed" : "Failed";
      if (result.connection === "Failed") return result;
      let viewport = false,
        unsupported = false,
        framed =
          !!headers["x-frame-options"] ||
          /\bframe-ancestors\b/i.test(
            String(headers["content-security-policy"] ?? ""),
          );
      const parser = new Parser({
        onopentag(tag, a) {
          if (
            tag === "meta" &&
            a.name?.toLowerCase() === "viewport" &&
            /width\s*=\s*device-width/i.test(a.content ?? "")
          )
            viewport = true;
          if (
            tag === "meta" &&
            a["http-equiv"]?.toLowerCase() === "content-security-policy" &&
            /\bframe-ancestors\b/i.test(a.content ?? "")
          )
            framed = true;
          if (tag === "a" && a.href) {
            try {
              const target = normalizeWebsite(new URL(a.href, current).href);
              if (!target.startsWith("https:")) unsupported = true;
            } catch {
              unsupported = true;
            }
          }
        },
      });
      parser.end(html);
      result.viewport = viewport ? "Passed" : "Warning";
      result.links = unsupported ? "Warning" : "Passed";
      result.framing = framed ? "Warning" : "Passed";
      return result;
    }
  } catch (err) {
    if (err instanceof Error && err.message === "Blocked destination")
      result.redirects = "Failed";
    // A connection failure is evidence from this network, never a successful TLS/mobile test.
    result.connection = "Failed";
    const code = (err as NodeJS.ErrnoException)?.code ?? "";
    result.tls = /CERT|TLS|SELF_SIGNED|VERIFY_LEAF/.test(code)
      ? "Failed"
      : "Not Tested";
  }
  return result;
}
