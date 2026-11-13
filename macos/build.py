from pathlib import Path
import json, plistlib, shutil, subprocess
root=Path(__file__).resolve().parent
workspace=root.parent
bundle=root/'口袋字卡.app'
contents=bundle/'Contents'
resources=contents/'Resources'
macos=contents/'MacOS'
resources.mkdir(parents=True,exist_ok=True);macos.mkdir(exist_ok=True)
source=root.parent/'app'
runtime=resources/'runtime'
if runtime.exists():shutil.rmtree(runtime)
runtime.mkdir()
for name in ['serve.py','local_art.py','local_raster.py','local_raster_runner.py','pairing.py','connection.py']:shutil.copy2(source/name,runtime/name)
for name in ['dist','vendor']:shutil.copytree(source/name,runtime/name,ignore=shutil.ignore_patterns('__pycache__','.DS_Store'))
shutil.copy2(root/'src/launch.py',resources/'launch.py')
cache=workspace/'build/mac-launcher/module-cache';cache.mkdir(parents=True,exist_ok=True)
subprocess.run(['/usr/bin/xcrun','swiftc','-module-cache-path',str(cache),'-framework','AppKit','-O',str(root/'src/Main.swift'),'-o',str(macos/'PocketCards')],check=True)
iconset=workspace/'build/mac-launcher/PocketCards.iconset';iconset.mkdir(exist_ok=True)
for size in [16,32,128,256,512]:
 for scale in [1,2]:
  pixels=size*scale
  output=iconset/('icon_%dx%d%s.png'%(size,size,'@2x' if scale==2 else ''))
  subprocess.run(['/usr/bin/sips','-z',str(pixels),str(pixels),str(source/'dist/icon-512.png'),'--out',str(output)],check=True,stdout=subprocess.DEVNULL)
if not (resources/'PocketCards.icns').exists():
 subprocess.run(['/usr/bin/iconutil','-c','icns',str(iconset),'-o',str(resources/'PocketCards.icns')],check=True)
metadata={'CFBundleName':'口袋字卡','CFBundleDisplayName':'口袋字卡','CFBundleIdentifier':'app.pocketcards.mac.launcher','CFBundleExecutable':'PocketCards','CFBundlePackageType':'APPL','CFBundleShortVersionString':'0.5.6','CFBundleVersion':'11','CFBundleIconFile':'PocketCards','NSHighResolutionCapable':True,'LSMinimumSystemVersion':'12.0'}
with (contents/'Info.plist').open('wb') as f:plistlib.dump(metadata,f)
subprocess.run(['/usr/bin/codesign','--force','--sign','-','--timestamp=none',str(bundle)],check=True)
subprocess.run(['/usr/bin/codesign','--verify','--deep','--strict',str(bundle)],check=True)
print(json.dumps({'app':str(bundle),'runtimeFiles':sum(1 for item in runtime.rglob('*') if item.is_file())},ensure_ascii=False))
