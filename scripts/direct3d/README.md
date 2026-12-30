# Checking shaders against Direct3D without Windows

Chrome on Windows turns WebGL shaders into HLSL and hands them to Microsoft's
compiler, which refuses some that every other system accepts. This runs that
same path, ANGLE on Direct3D 11 with `d3dcompiler_47.dll`, under Wine.

```bash
apt-get install -y wine wine64 xvfb gcc-mingw-w64-x86-64 libgl1-mesa-dri
mkdir -p /tmp/d3d && cd /tmp/d3d
# ANGLE and Microsoft's compiler, from the Windows build of Qt on PyPI
pip download PyQt5-Qt5==5.15.2 --platform win_amd64 --only-binary=:all: --no-deps -d .
unzip -j PyQt5_Qt5-*.whl '*/bin/libEGL.dll' '*/bin/libGLESv2.dll' '*/bin/d3dcompiler_47.dll'
x86_64-w64-mingw32-gcc -O1 -o check.exe /path/to/racer2/scripts/direct3d/check.c

# in the repository, with `npm run dev` going
node scripts/direct3d/capture.mjs /tmp/d3d/p.bin zee zee:high:rain zee:performance

cd /tmp/d3d; Xvfb :77 &
env -i HOME=$HOME PATH=$PATH WINEPREFIX=/tmp/d3d/wine WINEDEBUG=-all DISPLAY=:77 \
  LIBGL_ALWAYS_SOFTWARE=1 LANG=C.UTF-8 WINEDLLOVERRIDES="d3dcompiler_47=n" \
  /usr/lib/wine/wine64 check.exe p.bin
```

It prints a dot for each program that links and draws, and Microsoft's own
message for each that does not. The clean environment (`env -i`) matters: Wine
crashes with a long one. Compiling is slow, a few seconds a program. This ANGLE
is older than Chrome's, so a pass is strong evidence and not proof; it says
nothing about speed on a real graphics card.
