import { promisify } from "node:util";
import { execFile } from "node:child_process";
const curl = promisify(execFile);
import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import ipaddr from "ipaddr.js";
export function publicAddress(address) {
  if (!ipaddr.IPv4.isValid(address)) return false;
  const ip = ipaddr.IPv4.parse(address);
  return (
    address !== "168.63.129.16" &&
    ip.range() === "unicast" &&
    !ip.match(ipaddr.IPv4.parse("198.18.0.0"), 15)
  );
}
async function readPage(url, signal, userAgent = "Pixel App Builder") {
  const addresses = await lookup(url.hostname, { family: 4, all: true });
  if (!addresses.length || addresses.some((a) => !publicAddress(a.address)))
    throw Error("Blocked destination");
  if (process.env.PIXEL_USE_EGRESS_PROXY === "true") {
    const { stdout } = await curl(
      "curl",
      [
        "-q",
        "--silent",
        "--show-error",
        "--max-time",
        "6",
        "--max-filesize",
        "2097152",
        "--proto",
        "=https",
        "--connect-to",
        url.hostname + ":443:" + addresses[0].address + ":443",
        "--write-out",
        "\n%{response_code}\n%{content_type}\n%{redirect_url}",
        "--",
        url.href,
      ],
      { signal, maxBuffer: 2200000 },
    );
    const lines = stdout.split("\n"),
      location = lines.pop(),
      type = lines.pop(),
      status = Number(lines.pop());
    return {
      status,
      headers: { "content-type": type, location },
      html: lines.join("\n"),
    };
  }
  signal.throwIfAborted();
  // Connect to the checked address; preserve the original Host header and TLS hostname.
  const request = url.protocol === "https:" ? https.request : http.request;
  return new Promise((resolve, reject) => {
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
        const chunks = [];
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
        res.on("data", (chunk) => {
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
export async function inspectWebsite(input) {
  let url = new URL(normalizeWebsite(input));
  const signal = AbortSignal.timeout(6500);
  for (let hops = 0; hops < 4; hops++) {
    const { status, headers, html } = await Promise.race([
      readPage(url, signal),
      new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(Error("Timeout")), {
          once: true,
        }),
      ),
    ]);
    if ([301, 302, 303, 307, 308].includes(status) && headers.location) {
      url = new URL(normalizeWebsite(new URL(headers.location, url).href));
      continue;
    }
    if (
      status !== 200 ||
      !headers["content-type"]?.includes("text/html") ||
      !html.trim()
    )
      throw Error("Website must return an accessible HTML page.");
    return url.href;
  }
  throw Error("Too many redirects");
}
export function normalizeWebsite(value) {
  const u = new URL(value);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.port ||
    !u.hostname.includes(".") ||
    u.href.length > 2048
  )
    throw Error("Enter a public HTTPS website.");
  return u.href;
}
