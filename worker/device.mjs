// Optional single-use Android emulator smoke test. Run the QA process with --once.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { isAbsolute } from "node:path";
const exec = promisify(execFile);
export async function deviceSmoke(job, apk) {
  const serial = process.env.APPDOCK_QA_EMULATOR_SERIAL,
    adb = process.env.APPDOCK_QA_ADB;
  if (!serial || !adb || job.type !== "apk" || !process.argv.includes("--once"))
    return "Not Tested";
  if (
    !/^emulator-[0-9]{4,5}$/.test(serial) ||
    !isAbsolute(adb) ||
    !/^([a-z][a-z0-9_]*\.)+[a-z][a-z0-9_]*$/.test(job.configuration.packageId)
  )
    return "Not Tested";
  const cmd = async (args, timeout = 5000) =>
    (
      await exec(adb, ["-s", serial, ...args], { timeout, maxBuffer: 65536 })
    ).stdout.trim();
  const pkg = job.configuration.packageId;
  let ownsDevice = false,
    installed = false;
  try {
    if (
      (await cmd(["shell", "getprop", "ro.kernel.qemu"])) !== "1" ||
      (await cmd(["shell", "getprop", "sys.boot_completed"])) !== "1"
    )
      return "Not Tested";
    if (await cmd(["shell", "pm", "list", "packages", "-3"]))
      return "Not Tested";
    ownsDevice = true;
    if (
      !(await cmd(["install", "--no-streaming", apk], 20000)).includes(
        "Success",
      )
    )
      return "Failed";
    installed = true;
    const launch = await cmd(
      [
        "shell",
        "am",
        "start",
        "-W",
        "-n",
        pkg + "/io.appdock.shell.MainActivity",
      ],
      10000,
    );
    if (!/Status:\s*ok/.test(launch)) return "Failed";
    await new Promise((r) => setTimeout(r, 2500));
    return /^\d+(?: \d+)*$/.test(await cmd(["shell", "pidof", pkg]))
      ? "Passed"
      : "Failed";
  } catch {
    return ownsDevice ? "Failed" : "Not Tested";
  } finally {
    if (installed) await cmd(["uninstall", pkg]).catch(() => {});
    if (ownsDevice) await cmd(["emu", "kill"]).catch(() => {});
  }
}
