// The page behind "Open X to post" when the post has a video (docs/persona/). X's compose link can only carry words, so
// on a phone one tap hands the words and the video to the X app through the phone's own share sheet. A computer has no
// such sheet for X: there it saves the video and opens X with the words filled in.

const safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function sharePage(p: { body: string; xUrl: string; video: string; name: string }): string {
  const data = JSON.stringify(p).replace(/</g, "\\u003c");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Post on X · Smashy</title>
<style>body{margin:0;background:#0d0b2a;color:#fff;font:17px/1.5 system-ui,sans-serif}main{max-width:30rem;margin:auto;padding:1.25rem;display:grid;gap:1rem}p{margin:0;white-space:pre-wrap}video{width:100%;max-height:50vh;background:#000}button,a{display:block;box-sizing:border-box;width:100%;padding:1rem;border:0;font:700 1.1rem system-ui,sans-serif;text-align:center;text-decoration:none;cursor:pointer}#go{background:#ffd23f;color:#0d0b2a}#go:disabled{opacity:.6}.more{background:#232150;color:#fff}#say{color:#b8b4e8;min-height:1.5em}</style></head>
<body><main><button id="go" disabled>Getting the video…</button><p id="say" role="status"></p><p>${safe(p.body)}</p><video src="${safe(p.video)}" controls muted playsinline preload="metadata"></video>
<a class="more" href="${safe(p.video)}" download="${safe(p.name)}">Save the video</a><a class="more" href="${safe(p.xUrl)}">Open X with the words</a></main>
<script>
const p=${data},go=document.getElementById("go"),say=document.getElementById("say");
let file=null;
const phone=matchMedia("(pointer: coarse)").matches;
fetch(p.video).then(r=>{if(!r.ok)throw 0;return r.blob()}).then(b=>{
  file=new File([b],p.name,{type:"video/mp4"});
  const share=phone&&navigator.canShare&&navigator.canShare({files:[file],text:p.body});
  go.textContent=share?"Share to X":"Save the video and open X";
  say.textContent=share?"Pick X. The words are copied too, in case X leaves them out: just paste.":"Then drop the saved video onto the post.";
  go.disabled=false;
  go.onclick=async()=>{
    if(share){
      try{navigator.clipboard.writeText(p.body).catch(()=>{})}catch{}
      try{await navigator.share({files:[file],text:p.body})}catch(e){if(e.name!=="AbortError")say.textContent="Sharing didn't work here. Use the two buttons below."}
      return;
    }
    const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=p.name;a.click();
    window.open(p.xUrl,"_blank","noopener");
  };
}).catch(()=>{go.textContent="The video didn't load";say.textContent="Use the two buttons below."});
</script></body></html>`;
}
