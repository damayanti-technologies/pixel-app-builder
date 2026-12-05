"""Offline inspection inside the Stage 5 Linux sandbox. Only check IDs and outcomes leave it."""
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import ssl
import subprocess
import time
import xml.etree.ElementTree as ET
import zipfile
from PIL import Image

BT = "/opt/android/build-tools/35.0.0/"
JDK = "/opt/jdk/bin/"
BUNDLE = [JDK+"java", "-Xmx256m", "-jar", "/opt/bundletool.jar"]
ANDROID = "{http://schemas.android.com/apk/res/android}"
# Single DEX from the reviewed Stage 5 WebView implementation, identical in APK and AAB.
REVIEWED_DEX = "26d5049f24d1a7aea8afd23e008113fa2cf336d37a0875134d955e50a5590523"
results = {}
def check(name, ok):
    results[name] = "Passed" if ok else "Failed"

def tool(*args):
    return subprocess.run(args, check=True, timeout=35, capture_output=True, text=True,
                          errors="replace").stdout

def signing(name, apk, reference):
    if apk:
        pem_output = tool(BT+"apksigner", "verify", "--verbose", "--print-certs-pem", name)
    else:
        pem_output = tool(JDK+"keytool", "-printcert", "-rfc", "-jarfile", name)
    certificates = re.findall(r"-----BEGIN CERTIFICATE-----.*?-----END CERTIFICATE-----", pem_output, re.S)
    if len(certificates) != 1:
        raise ValueError("unexpected signer")
    pem = Path("public.pem")
    pem.write_text(certificates[0]+"\n")
    if not apk:
        # Trust only the public signer for JAR verification; -strict rejects unsigned entries.
        tool(JDK+"keytool","-importcert","-noprompt","-storetype","PKCS12","-alias","release",
             "-storepass","public-cert-only","-keystore","public.p12","-file",str(pem))
        tool(JDK+"jarsigner","-verify","-strict","-keystore","public.p12","-storepass","public-cert-only",name,"release")
    cert = ssl._ssl._test_decode_cert(str(pem))
    check("signature", ssl.cert_time_to_seconds(cert["notBefore"]) <= time.time() <= ssl.cert_time_to_seconds(cert["notAfter"]))
    if reference:
        check("continuity", hashlib.sha256(ssl.PEM_cert_to_DER_cert(certificates[0])).hexdigest() == reference)

def check_artwork(z, resources, apk):
    groups={}
    current=""
    for line in resources.splitlines():
        header=re.search(r'(?:resource 0x[0-9a-f]+ |0x[0-9a-f]+ - )([\w/]+)',line)
        if header:
            current=header.group(1)
        entry=re.search(r'(?:\(file\)|\[FILE\]) (res/[^ ]+)',line)
        if entry: groups.setdefault(current,[]).append(entry.group(1))
    sizes=[]
    for group in ["mipmap/launcher","drawable/splash_art","drawable/launcher_foreground"]:
        paths=groups.get(group,[])
        if group=="mipmap/launcher" and sum(p.endswith(".xml") for p in paths)!=1: return False
        if group!="mipmap/launcher" and len(paths)!=1: return False
        for filename in paths:
            raw=z.read(("" if apk else "base/")+filename)
            if filename.endswith(".xml"):
                if not raw: return False
                continue
            if len(raw)>12*1024*1024: return False
            with Image.open(io.BytesIO(raw)) as img:
                if img.format!="PNG" or max(img.size)>1200: return False
                img.load()
                alpha=img.convert("RGBA").getchannel("A")
                if alpha.getextrema()[1]==0: return False
                if group=="mipmap/launcher":
                    if img.width!=img.height: return False
                    sizes.append(img.width)
                if group=="drawable/launcher_foreground" and alpha.getextrema()[0]!=0:return False
    return sorted(sizes)==[48,72,96,144,192]

def inspect(job):
    apk=job["type"]=="apk";name="release."+job["type"];cfg=job["configuration"]
    prefix="" if apk else "base/";dex="classes.dex" if apk else "base/dex/classes.dex"
    path=Path(name)
    check("archive",path.stat().st_size==job["size"] and hashlib.sha256(path.read_bytes()).hexdigest()==job["sha256"])
    if results["archive"]=="Failed":return
    with zipfile.ZipFile(path) as z:
        entries=z.infolist();names=z.namelist()
        if (len(names)>512 or len(names)!=len(set(names)) or sum(e.file_size for e in entries)>64*1024*1024
            or any(n.startswith("/") or ".." in PurePosixPath(n).parts or "\\" in n for n in names)
            or z.testzip() is not None):
            check("archive",False);return
        expected={dex,prefix+"assets/app.json",("AndroidManifest.xml" if apk else "base/manifest/AndroidManifest.xml"),("resources.arsc" if apk else "base/resources.pb")}
        if not expected.issubset(names):
            check("archive",False);return
        patterns=r'(?:res/[\w./-]+\.(?:png|xml)|classes\.dex|assets/app\.json|AndroidManifest\.xml|resources\.arsc|META-INF/(?:MANIFEST\.MF|RELEASE\.(?:RSA|SF)|version-control-info\.textproto|com/android/build/gradle/app-metadata\.properties))' if apk else r'(?:base/(?:res/[\w./-]+\.(?:png|xml)|assets/app\.json|dex/classes\.dex|manifest/AndroidManifest\.xml|assets\.pb|resources\.pb|root/META-INF/(?:version-control-info\.textproto|com/android/build/gradle/app-metadata\.properties))|BundleConfig\.pb|META-INF/(?:MANIFEST\.MF|RELEASE\.(?:RSA|SF))|BUNDLE-METADATA/(?:com\.android\.tools\.build\.libraries/dependencies\.pb|com\.android\.tools\.build\.gradle/app-metadata\.properties|com\.android\.tools/d8\.json))'
        credential=re.compile(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|AIza[0-9A-Za-z_-]{35}|"type"\s*:\s*"service_account"')
        check("contents",all(re.fullmatch(patterns,n) and not credential.search(z.read(n)) for n in names))
        check("webview",hashlib.sha256(z.read(dex)).hexdigest()==REVIEWED_DEX and [n for n in names if n.endswith(".dex")]==[dex])
        try:check("embedded",json.loads(z.read(prefix+"assets/app.json"))==cfg)
        except (ValueError,UnicodeError):check("embedded",False)
        try:signing(name,apk,job.get("certificate"))
        except (ValueError,OSError,subprocess.CalledProcessError):check("signature",False)
        if apk:
            badging=tool(BT+"aapt2","dump","badging",name)
            manifest=tool(BT+"aapt2","dump","xmltree","--file","AndroidManifest.xml",name)
            resources=tool(BT+"aapt2","dump","resources",name)
            lines=badging.splitlines()
            check("metadata",f"package: name='{cfg['packageId']}' versionCode='{job['version']}' versionName='1.{job['version']}'" in badging
                  and f"application-label:'{cfg['name']}'" in lines and "minSdkVersion:'26'" in lines and "targetSdkVersion:'36'" in lines
                  and "launchable-activity: name='io.appdock.shell.MainActivity'" in badging)
            permissions=[l for l in lines if l.startswith("uses-permission")]
            components=re.findall(r'E: (activity|service|receiver|provider|activity-alias) \(',manifest)
            check("manifest",permissions==["uses-permission: name='android.permission.INTERNET'"] and components==["activity"]
                  and bool(re.search(r'usesCleartextTraffic\([^)]*\)=false',manifest)) and bool(re.search(r'allowBackup\([^)]*\)=false',manifest))
                  and not re.search(r'(?:debuggable\([^)]*\)=true|networkSecurityConfig\()',manifest))
        else:
            tool(*BUNDLE,"validate","--bundle="+name)
            root=ET.fromstring(tool(*BUNDLE,"dump","manifest","--bundle="+name))
            resources=tool(*BUNDLE,"dump","resources","--bundle="+name,"--values")
            app=root.find("application");sdk=root.find("uses-sdk")
            check("metadata",root.get("package")==cfg["packageId"] and root.get(ANDROID+"versionCode")==str(job["version"])
                  and root.get(ANDROID+"versionName")=="1."+str(job["version"]) and sdk.get(ANDROID+"minSdkVersion")=="26"
                  and sdk.get(ANDROID+"targetSdkVersion")=="36" and app.get(ANDROID+"label")=="@string/app_name"
                  and ('[STR] "'+cfg["name"]+'"') in resources and app.get(ANDROID+"icon")=="@mipmap/launcher")
            check("manifest",[el.get(ANDROID+"name") for el in root if el.tag.startswith("uses-permission")]==["android.permission.INTERNET"]
                  and [e.tag for e in app if e.tag in {"activity","service","receiver","provider","activity-alias"}]==["activity"]
                  and app.find("activity").get(ANDROID+"name")=="io.appdock.shell.MainActivity"
                  and app.get(ANDROID+"usesCleartextTraffic")=="false" and app.get(ANDROID+"allowBackup")=="false"
                  and app.get(ANDROID+"debuggable","false")=="false" and app.get(ANDROID+"networkSecurityConfig") is None)
        try:check("artwork",check_artwork(z,resources,apk))
        except (KeyError,ValueError,OSError):check("artwork",False)

if __name__=="__main__":
    interrupted=False
    try:inspect(json.loads(Path("job.json").read_text()))
    except (zipfile.BadZipFile,subprocess.CalledProcessError,ET.ParseError):check("archive",False)
    except Exception:interrupted=True
    print(json.dumps({"results":results,"interrupted":interrupted}))
