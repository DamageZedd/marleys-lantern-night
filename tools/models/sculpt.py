"""Step 1: pictures to latent shapes. Usage: sculpt.py steps seed name..."""
import sys, time
sys.path.insert(0, r'C:\ModelLab\TripoSG')
import torch
from PIL import Image
from triposg.pipelines.pipeline_triposg import TripoSGPipeline
steps, seed, names = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3:]
class Finished(Exception): pass
pipe = TripoSGPipeline.from_pretrained(r'C:\ModelLab\weights16', torch_dtype=torch.float16, low_cpu_mem_usage=True)
pipe.image_encoder_dinov2.to('cuda'); pipe.transformer.to('cuda'); pipe.vae.to('cuda')
pipe.set_progress_bar_config(disable=True)
for n in names:
    t = time.time()
    def keep(p, i, ts, kw):
        if i == steps - 1:
            torch.save(kw['latents'].float().cpu(), rf'C:\ModelLab\out\{n}_{seed}.pt'); raise Finished
        return {}
    try:
        with torch.no_grad(), torch.autocast('cuda', dtype=torch.float16):
            pipe(image=Image.open(rf'C:\ModelLab\in\{n}.png').convert('RGB'), generator=torch.Generator('cuda').manual_seed(seed), num_inference_steps=steps, guidance_scale=7.0, callback_on_step_end=keep)
    except Finished:
        print('SCULPTED', n, round(time.time() - t), 's', flush=True)
