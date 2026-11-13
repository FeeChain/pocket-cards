#!/usr/bin/env python3
"""Build with JDK 17+ and Android SDK platform/build-tools 35; no Gradle needed."""
from pathlib import Path
import hashlib, json, os, re, shutil, subprocess, zipfile

project = Path(__file__).resolve().parent
root = project.parent
build = root / 'build/android'
env = os.environ.copy()


def required_path(value, name):
    path = Path(value).expanduser() if value else None
    if path is None or not path.exists():
        raise SystemExit('Set %s to an installed tool path; see docs/DEVELOPMENT.md.' % name)
    return path.resolve()


sdk = required_path(env.get('ANDROID_SDK_ROOT') or env.get('ANDROID_HOME'), 'ANDROID_SDK_ROOT')
jdk = required_path(env.get('JAVA_HOME'), 'JAVA_HOME')
android = required_path(env.get('ANDROID_JAR', str(sdk / 'platforms/android-35/android.jar')), 'ANDROID_JAR')
versions = sorted((sdk / 'build-tools').glob('*'), key=lambda p: tuple(int(n) for n in re.findall(r'\d+', p.name)))
bt = required_path(env.get('ANDROID_BUILD_TOOLS', str(versions[-1]) if versions else ''), 'ANDROID_BUILD_TOOLS')
env['JAVA_HOME'] = str(jdk)
env['PATH'] = str(jdk / 'bin') + os.pathsep + env.get('PATH', '')
# Only generated output is removed; signing keys live outside this folder.
if build.exists():
    shutil.rmtree(build)
build.mkdir(parents=True)
assets = build / 'assets/www'
shutil.copytree(root / 'app/dist', assets, ignore=shutil.ignore_patterns('downloads', 'install.html', 'admin.html', 'admin.js', 'admin.css', 'vendor', 'pair.html', 'pair.js'))
index = assets / 'index.html'
index.write_text(index.read_text().replace('離線功能需 HTTPS 或本機 localhost。手機透過區域網路 HTTP 可試用全部核心操作，但不會啟用離線安裝。', 'App 內置字卡與圖片，無網絡也可學習。同步需要同一 Wi-Fi；解除安裝或清除應用程式資料會移除手機上的記錄。'))
resources = build / 'res'
shutil.copytree(project / 'res', resources)
(resources / 'drawable').mkdir(exist_ok=True)
shutil.copy2(assets / 'icon-192.png', resources / 'drawable/app_icon.png')


def run(command):
    subprocess.run([str(part) for part in command], env=env, check=True)


run([bt / 'aapt2', 'compile', '--dir', resources, '-o', build / 'resources.zip'])
run([bt / 'aapt2', 'link', '-o', build / 'unsigned.apk', '--manifest', project / 'AndroidManifest.xml', '-I', android, '--java', build / 'generated', '-A', build / 'assets', build / 'resources.zip'])
(build / 'classes').mkdir()
sources = list((project / 'src').rglob('*.java')) + list((build / 'generated').rglob('*.java'))
run([jdk / 'bin/javac', '-encoding', 'UTF-8', '-source', '8', '-target', '8', '-classpath', android, '-d', build / 'classes', *sources])
run([bt / 'd8', '--lib', android, '--min-api', '26', '--output', build, *list((build / 'classes').rglob('*.class'))])
with zipfile.ZipFile(build / 'unsigned.apk', 'a', zipfile.ZIP_DEFLATED) as archive:
    for dex in build.glob('classes*.dex'):
        archive.write(dex, dex.name)
run([bt / 'zipalign', '-f', '-p', '4', build / 'unsigned.apk', build / 'aligned.apk'])

# Local builds use a persistent development key. Publisher keys are never bundled.
keystore = Path(env.get('POCKETCARDS_KEYSTORE', str(root / 'build/signing/development.jks'))).expanduser()
alias = env.get('POCKETCARDS_KEY_ALIAS', 'pocketcards')
if 'POCKETCARDS_KEYSTORE' in env:
    required_path(str(keystore), 'POCKETCARDS_KEYSTORE')
    if not env.get('POCKETCARDS_KEYSTORE_PASSWORD'):
        raise SystemExit('Set POCKETCARDS_KEYSTORE_PASSWORD when supplying a signing key.')
else:
    env['POCKETCARDS_KEYSTORE_PASSWORD'] = 'android'
    keystore.parent.mkdir(parents=True, exist_ok=True)
    if not keystore.exists():
        run([jdk / 'bin/keytool', '-genkeypair', '-keystore', keystore, '-storetype', 'JKS', '-storepass:env', 'POCKETCARDS_KEYSTORE_PASSWORD', '-keypass:env', 'POCKETCARDS_KEYSTORE_PASSWORD', '-alias', alias, '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10000', '-dname', 'CN=Pocket Cards Development, O=Local Development, C=HK'])
        keystore.chmod(0o600)
version = re.search(r'android:versionName="([^"]+)"', (project / 'AndroidManifest.xml').read_text()).group(1)
output = build / ('pocket-cards-%s.apk' % version)
run([bt / 'apksigner', 'sign', '--ks', keystore, '--ks-key-alias', alias, '--ks-pass', 'env:POCKETCARDS_KEYSTORE_PASSWORD', '--key-pass', 'env:POCKETCARDS_KEYSTORE_PASSWORD', '--out', output, build / 'aligned.apk'])
run([bt / 'apksigner', 'verify', '--verbose', output])
run([bt / 'zipalign', '-c', '-p', '4', output])
digest = hashlib.sha256(output.read_bytes()).hexdigest()
(build / 'SHA256SUMS.txt').write_text(digest + '  ' + output.name + '\n')
print(json.dumps({'apk': str(output), 'bytes': output.stat().st_size, 'sha256': digest}))
