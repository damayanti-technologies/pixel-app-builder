"""Exercise the customer report on a local Firebase emulator and a running QA worker."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

base=os.environ["APPDOCK_TEST_WEB_ORIGIN"]
assert urlparse(base).hostname in {"localhost","127.0.0.1"}
build=os.environ["APPDOCK_TEST_BUILD_ID"]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH","/usr/bin/chromium"),args=["--no-sandbox"])
    page=browser.new_page(viewport={"width":1280,"height":960})
    page.set_default_timeout(25000)
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.goto(base+"/login")
    page.get_by_label("Email address",exact=True).fill(os.environ["APPDOCK_TEST_EMAIL"])
    page.get_by_label("Password",exact=True).fill(os.environ["APPDOCK_TEST_PASSWORD"])
    page.get_by_role("button",name="Sign in",exact=True).click()
    page.wait_for_url("**/dashboard")
    page.goto(base+"/dashboard/history")
    page.locator('a[href="/dashboard/builds/'+build+'"]').click()
    report=page.get_by_role("region",name="Quality report")
    expect(report).to_be_visible()
    report.locator("summary",has_text="Artifact").click()
    expect(report.get_by_text("Archive integrity and recorded SHA-256")).to_be_visible()
    report.locator("summary",has_text="Runtime").click()
    expect(report.locator("details").filter(has_text="Installation, launch and process stability").get_by_text("Not Tested",exact=True).first).to_be_visible()
    for width in (1280,390,320):
        page.set_viewport_size({"width":width,"height":960})
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
    page.set_viewport_size({"width":1280,"height":960})
    report.get_by_role("button",name="Retest this build").click()
    expect(report.locator(".quality-status[aria-live]")).to_have_text(__import__("re").compile("Queued|Testing"))
    expect(report.get_by_role("button",name="Retest this build")).to_be_visible(timeout=100000)
    expect(report.locator("summary",has_text="Security")).to_be_visible()
    report.locator("summary",has_text="Artifact").click()
    report.scroll_into_view_if_needed()
    if os.environ.get("APPDOCK_TEST_SCREENSHOT"):
        report.screenshot(path=os.environ["APPDOCK_TEST_SCREENSHOT"])
    assert not errors,errors
    browser.close()
    print("Passed owner sign-in, history, QA report, missing-device evidence, three viewport widths and asynchronous retest.")
