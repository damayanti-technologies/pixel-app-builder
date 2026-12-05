"""Test the signed-in publishing workflow on a disposable Firebase emulator project."""
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
base=os.environ["APPDOCK_TEST_WEB_ORIGIN"]
assert urlparse(base).hostname in {"localhost","127.0.0.1"}
path=base+"/dashboard/applications/"+os.environ["APPDOCK_TEST_APPLICATION_ID"]+"/publishing"
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH","/usr/bin/chromium"),args=["--no-sandbox"])
    page=browser.new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(base+"/login")
    page.get_by_label("Email address",exact=True).fill(os.environ["APPDOCK_TEST_EMAIL"])
    page.get_by_label("Password",exact=True).fill(os.environ["APPDOCK_TEST_PASSWORD"])
    page.get_by_role("button",name="Sign in",exact=True).click()
    page.wait_for_url("**/dashboard")
    page.goto(path+"/listing")
    field=page.get_by_label("Short description",exact=False)
    field.fill("x"*81)
    page.get_by_role("button",name="Save preparation").click()
    expect(page.get_by_role("alert")).to_contain_text("80 characters")
    field.fill("Preview a website on Android.")
    page.get_by_role("button",name="Save preparation").click()
    expect(page.get_by_role("status")).to_contain_text("Saved")
    page.reload()
    expect(field).to_have_value("Preview a website on Android.")
    nav=page.get_by_role("navigation",name="Publishing preparation")
    for width in (1280,390,320):
        page.set_viewport_size({"width":width,"height":940})
        for tab in ("Store assets","Privacy and Data safety","Publishing checklist","AAB downloads","Publishing guide","Publishing overview","Store listing"):
            nav.get_by_text(tab,exact=True).click()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),(width,tab)
    nav.get_by_text("AAB downloads",exact=True).click()
    expect(page.get_by_role("link",name="Build details and quality report").first).to_be_visible()
    with page.expect_download() as download:
        page.get_by_role("button",name="Download AAB").click()
    assert download.value.suggested_filename.lower().endswith(".aab")
    nav.get_by_text("Publishing overview",exact=True).click()
    expect(page.get_by_role("heading",name="Release readiness")).to_be_visible()
    expect(page.get_by_role("button",name="Confirm release review")).to_have_count(0)
    if os.getenv("APPDOCK_TEST_SCREENSHOT"):
        page.set_viewport_size({"width":1280,"height":960})
        page.screenshot(path=os.environ["APPDOCK_TEST_SCREENSHOT"])
    assert not errors,errors
    browser.close()
    print("Passed publishing navigation, listing validation, save/resume, secure AAB download, readiness blocking and three viewport widths.")
