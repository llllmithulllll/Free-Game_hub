export const siteStyles = `
:root{--gh-text:#f5f7fa;--gh-muted:#a5afbd;--gh-border:#38414e;--gh-surface:#1a1f27;--gh-surface-raised:#252c36;--gh-accent:#f5c518;--gh-accent-text:#f5c518;--gh-on-accent:#111318}
.site-bar a.appearance{display:flex;align-items:center;justify-content:center;width:36px;height:42px}
.site-bar a.appearance:hover{color:var(--gh-accent-text)}
.site-head,.store{font:15px/1.45 system-ui,sans-serif;color:var(--gh-text);flex:none}
.site-head{border-bottom:1px solid var(--gh-border);background:var(--gh-surface)}
.site-head *, .store *{box-sizing:border-box}
.site-bar,.store-inner{width:min(92%,1360px);margin:auto}
.site-bar,.site-bar nav,.site-bar .brand,.toolbar,.line,.choices,.search,.slides{display:flex;align-items:center;gap:14px}
.site-bar{min-height:72px}
.site-bar a,.store a{color:inherit;text-decoration:none;font:inherit}
.site-bar .brand{font-size:23px;font-weight:850;letter-spacing:-1px;gap:4px;margin-right:3%}
.site-bar nav{gap:clamp(14px,2.4vw,38px);margin-right:auto}
.site-bar nav a{color:var(--gh-muted);font-weight:600;padding:24px 0;border-bottom:3px solid transparent}
.site-bar nav a.current,.site-bar nav a:hover{color:var(--gh-accent-text);border-color:currentColor}
.site-bar button,.store button,.store a.primary,.site-bar a.primary,.search{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:42px;background:var(--gh-surface);color:inherit;border:1px solid var(--gh-border);border-radius:10px;cursor:pointer;font:600 14px system-ui;padding:0 16px}
.site-bar button{padding:0;width:42px}
.store a.primary,.site-bar a.primary,.store button[aria-pressed=true]:not(.slides button){background:var(--gh-accent);color:var(--gh-on-accent);border-color:transparent}
.site-bar button:hover,.store button:hover,.search:focus-within{border-color:var(--gh-accent)}
a:focus-visible,button:focus-visible,[role=button]:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid var(--gh-accent-text)!important;outline-offset:2px}
.store{flex:1;min-height:0;overflow:auto}
.store-inner{padding:28px 0 64px}
.toolbar{margin-bottom:23px}
.store h1,.store h2{margin:0;line-height:1.14;letter-spacing:-.035em}
.store h1{margin-right:auto;font-size:clamp(26px,3vw,34px)}
.search{width:min(38vw,480px);color:var(--gh-muted);cursor:text}
.search input{background:none;color:var(--gh-text);font:400 15px system-ui;border:none;outline:none!important;min-width:0;flex:1}
.search input::placeholder{color:var(--gh-muted)}
.spot{isolation:isolate;position:relative;overflow:hidden;border-radius:20px;color:white;background:#10141c;min-height:clamp(320px,29vw,408px);display:flex;align-items:center}
.scene,.spot:before{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2}
.spot:before{content:"";z-index:-1;background:linear-gradient(90deg,rgba(8,12,22,.98),rgba(8,12,22,.68) 37%,transparent 83%),linear-gradient(0deg,#090d17aa,transparent 68%)}
.spot-copy{padding:4%;width:62%}
.spot strong{font-size:12px;letter-spacing:.18em;color:#ffdb56}
.spot h2{font-size:clamp(32px,4vw,58px);margin:12px 0;line-height:1.05;overflow-wrap:anywhere}
.spot p{margin:0 0 25px;color:#e0e5ef}
.slides{position:absolute;right:3%;bottom:8%;gap:9px}
.slides button{padding:0;border:2px solid #ffffff44;width:clamp(48px,5vw,70px);overflow:hidden;aspect-ratio:3/4;transition:transform .2s}
.slides button[aria-pressed=true]{border-color:var(--gh-accent);transform:translateY(-7px)}
.slides img,.poster img{width:100%;height:100%;object-fit:cover}
.line{justify-content:space-between;margin:30px 0 18px}
.line span,.store small{color:var(--gh-muted);font-size:14px}
.covers{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:24px 18px}
.covers article{position:relative;min-width:0}
.covers a{display:block}
.poster{aspect-ratio:3/4;display:grid;place-items:center;background:var(--gh-surface);border-radius:13px;overflow:hidden;transition:transform .2s;margin-bottom:11px}
.covers a:hover .poster{transform:translateY(-4px);box-shadow:0 0 0 2px var(--gh-accent)}
.covers b{display:block;text-overflow:ellipsis;overflow:hidden;white-space:nowrap;font-size:16px}
.covers button{position:absolute;right:9px;top:9px;background:#070b14d9;color:white;padding:8px;min-height:36px;border-color:#ffffff42}
.store .more{margin:32px auto;display:flex}
.store aside{background:var(--gh-surface);border-radius:14px;padding:18px;margin-bottom:20px}
.store aside .line{margin-top:0}
.choices{gap:7px;flex-wrap:wrap;margin-top:12px}
.choices b{width:100%;font-size:13px;color:var(--gh-muted)}
.choices button{min-height:34px;padding:0 12px;font-size:13px}
.offers .toolbar{flex-wrap:wrap}
.offers select{background:var(--gh-surface);color:var(--gh-text);border:1px solid var(--gh-border);border-radius:10px;min-height:42px;padding:0 12px;font:inherit;max-width:100%}
.offers .search{min-width:155px}.offers select{flex-shrink:1}@media(max-width:480px){.offers .search{flex-basis:100%}.offers select{width:100%}}
.offers .market{margin:-10px 0 18px;color:var(--gh-muted)}
.offer-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,268px),1fr));gap:20px;margin:20px 0 30px}
.offer-grid .offer{display:flex;flex-direction:column;min-width:0;background:var(--gh-surface);border:1px solid var(--gh-border);border-radius:16px;overflow:hidden;transition:transform .18s,border-color .18s}
.offer:hover{border-color:var(--gh-accent-border);transform:translateY(-3px)}
.offer-body{display:flex;flex-direction:column;gap:7px;flex:1;padding:16px;overflow-wrap:anywhere}
.offer h3{margin:0;font-size:17px;line-height:1.3}
.offer small{font-size:13px}
.offer-actions,.price{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:auto;padding-top:13px}
.offer-actions button,.offer-actions a.primary{flex:auto;min-height:36px;padding:0 7px;font-size:12px}
.offer-actions button:disabled{cursor:default;color:var(--gh-muted)}
.price strong{font-size:17px}
.price del{color:var(--gh-muted);font-size:13px}
.price b{margin-left:auto;background:#a4f0c9;color:#103624;border-radius:7px;padding:4px 8px;font-size:13px}
.giveaway-art,.deal-art{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:var(--gh-surface-raised)}
.deal-art{display:grid;place-items:center;position:relative;overflow:hidden;background:radial-gradient(ellipse at top right,var(--gh-accent-border),var(--gh-surface-raised) 80%)}
.deal-art img{position:absolute;width:100%;height:100%;object-fit:contain}
.deal-art .blur{object-fit:cover;filter:blur(13px) brightness(.55);transform:scale(1.2)}
.offers [role=status]:not(:empty){padding:24px 0;color:var(--gh-muted)}
@media(max-width:1100px){.covers{grid-template-columns:repeat(5,minmax(0,1fr))}}
@media(max-width:900px){.covers{grid-template-columns:repeat(4,minmax(0,1fr))}.site-bar .brand{margin-right:0}.site-bar nav{gap:12px}}
@media(max-width:840px){
.site-bar{flex-wrap:wrap;gap:6px;padding-top:8px}.site-bar .brand{margin-right:auto}.site-bar nav{width:100%;order:3;justify-content:space-between;gap:5px}.site-bar nav a{font-size:13px;padding:10px 0}
.toolbar{flex-wrap:wrap;gap:10px;margin-bottom:16px}.store h1{width:100%}.search{flex:1;min-width:0}
.store-inner{padding-top:18px}.spot-copy{width:100%;padding:24px 20px 112px}.slides{left:20px;bottom:18px}.spot:before{background:linear-gradient(90deg,#080c16ef,#080c1666)}
.covers{grid-template-columns:repeat(3,minmax(0,1fr));gap:18px 12px}.line h2{font-size:20px}
}
@media(max-width:520px){.covers{grid-template-columns:repeat(2,minmax(0,1fr))}.covers b{font-size:14px}.site-bar nav a{font-size:12px}.site-bar .brand{font-size:20px}.slides button{width:42px}}
`;
