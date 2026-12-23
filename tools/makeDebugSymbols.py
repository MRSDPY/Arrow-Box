"""Native debug symbols zip for Play Console. Run after every release build (the build deletes the old zip):

    python tools/makeDebugSymbols.py

Zips the release .so files as <abi>/<file>.so and checks they are the same files as in the release AAB.
"""
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(ROOT, 'android', 'app', 'build')
LIBS = os.path.join(BUILD, 'intermediates', 'merged_native_libs', 'release', 'mergeReleaseNativeLibs', 'out', 'lib')
AAB = os.path.join(BUILD, 'outputs', 'bundle', 'release', 'app-release.aab')
OUT = os.path.join(BUILD, 'outputs', 'native-debug-symbols', 'release', 'native-debug-symbols.zip')

if not os.path.isdir(LIBS) or not os.path.isfile(AAB):
    sys.exit('No release build found. First: HSCore\\tools\\android.cmd bundleRelease assembleRelease')

files = {}
for folder, _, names in os.walk(LIBS):
    for name in names:
        if name.endswith('.so'):
            path = os.path.join(folder, name)
            files[os.path.relpath(path, LIBS).replace(os.sep, '/')] = path

with zipfile.ZipFile(AAB) as aab:
    shipped = {n[len('base/lib/'):]: n for n in aab.namelist() if n.startswith('base/lib/') and n.endswith('.so')}
    wrong = sorted(set(files) ^ set(shipped))
    for name in sorted(set(files) & set(shipped)):
        with open(files[name], 'rb') as f:
            if f.read() != aab.read(shipped[name]):
                wrong.append(name)
if wrong or not files:
    sys.exit('Not made, these libraries differ from the AAB: ' + (', '.join(wrong) or 'none found'))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as z:
    for name in sorted(files):
        z.write(files[name], name)
print('OK %d libraries, all match the AAB -> %s' % (len(files), os.path.relpath(OUT, ROOT)))
