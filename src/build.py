from pathlib import Path
import base64, os, subprocess, tempfile

src = Path(__file__).resolve().parent
root = src.parent
model = Path(os.environ.get('JUMP_ASSETS', str(root / 'assets')))
bundler = os.environ.get('ESBUILD', 'esbuild')

def b64(path):
    return base64.b64encode(path.read_bytes()).decode('ascii')

with tempfile.TemporaryDirectory() as tmp:
    bundle = Path(tmp)/'game.js'
    subprocess.run([bundler,str(src/'game.mjs'),'--bundle','--format=iife','--minify','--target=es2020',f'--outfile={bundle}'],check=True)
    page = (src/'shell.html').read_text().replace('__ASSET__',b64(model/'player.glb')).replace('__STILL__',b64(model/'three-views.jpg')).replace('__BUNDLE__',bundle.read_text().replace('</script',r'<\/script'))
    (root/'play.html').write_text(page)
    print('play.html:', (root/'play.html').stat().st_size, 'bytes')
