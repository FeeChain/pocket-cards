"""Executed with the isolated MFLUX environment; never imports in serve.py."""
from pathlib import Path
import json,sys,tempfile,shutil

def main():
    request=json.loads(Path(sys.argv[1]).read_text());output=Path(request['output'])
    word=request['word']
    comparison=word.strip().lower() in {'高','矮','長','长','短','大','小','多','少','tall','short','long','big','small','more','less'}
    prompt=('A single isolated vector-style illustration of '+word+'. '
            'Show the common literal meaning with one unmistakable object, or a simple everyday action with only essential people. '
            +('Show two similar objects or people differing in this property, with one clear arrow pointing to the target. ' if comparison else '')+
            'Clean bold dark green outlines, simple flat natural colors, friendly rounded shapes, a completely plain white background, large centered subject. '
            'Only the depicted subject is visible. The entire image contains absolutely no typography, text, lettering, captions, labels, watermark, frame or border.')
    from mflux.models.z_image.cli.z_image_turbo_generate import main as generate
    # MFLUX appends a suffix when the output exists. An isolated path ensures a
    # retry reads this generation, never the previous rejected image.
    with tempfile.TemporaryDirectory(prefix='pocket-card-render-') as folder:
        png=Path(folder)/'render.png'
        sys.argv=['pocket-cards-local-artist','--model','filipstrand/Z-Image-Turbo-mflux-4bit','--steps','9','--width','512','--height','512','--seed',str(request['seed']),'--mlx-cache-limit-gb','1','--low-ram','--no-exif','--prompt',prompt,'--output',str(png)]
        generate()
        from PIL import Image
        image=Image.open(png).convert('RGB');image.thumbnail((256,256),Image.Resampling.LANCZOS);image.save(output,'WEBP',quality=82,method=6)
        shutil.copy2(png,output.with_suffix('.png'))

if __name__=='__main__':main()
